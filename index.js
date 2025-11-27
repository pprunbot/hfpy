const express = require('express');
const fetch = require('node-fetch');  // 用于发起 HTTP 请求
const app = express();
const PORT = process.env.PORT || 3000;

// 公共函数：设置 CORS 响应头
function setCORSHeaders(res) {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

// 处理预检 OPTIONS 请求
app.options('*', (req, res) => {
  setCORSHeaders(res);
  res.sendStatus(200);
});

// 主代理处理逻辑
app.use(async (req, res) => {
  try {
    console.log(`收到请求：${req.method} ${req.originalUrl}`);

    // 提取请求路径中的目标 URL（去除最前面的 "/"）
    let encodedUrl = req.path.substring(1);
    if (req.url.includes('?')) {
      encodedUrl += req.url.substring(req.url.indexOf('?'));
    }

    // 对提取到的 URL 进行解码（处理百分号编码）
    let targetUrl;
    try {
      targetUrl = decodeURIComponent(encodedUrl);
    } catch (e) {
      console.error('URL 解码错误:', e);
      res.status(400).send('URL 解码错误');
      return;
    }
    console.log('代理目标URL:', targetUrl);

    // 验证目标 URL 格式，必须以 http 或 https 开头
    if (!/^https?:\/\//i.test(targetUrl)) {
      res.status(400).send('');
      return;
    }

    // 构造转发请求选项，继承客户端方法和头部
    const headers = { ...req.headers };
    delete headers.host;
    const requestOptions = {
      method: req.method,
      headers,
      redirect: 'manual'
    };
    if (!['GET', 'HEAD'].includes(req.method)) {
      requestOptions.body = req;
    }

    // 发出请求到目标地址
    const targetResponse = await fetch(targetUrl, requestOptions);
    console.log('目标响应状态:', targetResponse.status);

    // 设置 CORS 响应头
    setCORSHeaders(res);

    // 转发目标响应的头部（部分头部不转发，如 content-encoding 与 transfer-encoding）
    targetResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'location') {
        // 修改重定向的 Location，将目标地址转换为代理地址
        res.setHeader('location', `${req.protocol}://${req.get('host')}/${value}`);
      } else if (!['transfer-encoding', 'content-encoding'].includes(key.toLowerCase())) {
        res.setHeader(key, value);
      }
    });

    res.status(targetResponse.status);
    const contentType = targetResponse.headers.get('content-type') || '';

    if (contentType.includes('text/html')) {
      // 对 HTML 内容，先读取为文本内容进行相对路径重写
      let bodyText = await targetResponse.text();

      // 计算目标的 Origin（例如 "https://github.com"）
      const targetOrigin = new URL(targetUrl).origin;
      const encodedOrigin = encodeURIComponent(targetOrigin);

      // 简单正则替换：将 href、src、action 属性中以 "/" 开头（但不以 "//"开头）的相对链接改写为代理路径
      bodyText = bodyText.replace(/(href|src|action)=["']\/(?!\/)/g, `$1="/${encodedOrigin}/`);

      // 删除 content-length 和 content-encoding 头部，避免与修改后的内容不匹配
      res.removeHeader('content-length');
      res.removeHeader('content-encoding');

      res.send(bodyText);
    } else {
      // 对于非 HTML 内容，直接流式转发（无需缓冲整个内容）
      if (targetResponse.body) {
        targetResponse.body.pipe(res);
      } else {
        res.end();
      }
    }
  } catch (err) {
    console.error('请求处理错误:', err);
    res.status(500).send('服务器内部错误');
  }
});

// 启动代理服务器
app.listen(PORT, () => console.log(`代理运行在端口 ${PORT}`));
