# 使用轻量 Node.js 运行时镜像
FROM node:14-alpine

# 创建并设置工作目录
WORKDIR /app

# 复制 package.json 并安装依赖
COPY package.json /app/
RUN npm install --production

# 复制全部应用代码
COPY . /app

# 暴露服务端口
EXPOSE 3000

# 启动应用
CMD ["node", "index.js"]
