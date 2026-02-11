FROM node:18-alpine

WORKDIR /app

# 复制依赖声明
COPY package*.json ./
COPY client/package*.json ./client/

# 安装依赖
RUN npm install --production
RUN cd client && npm install

# 复制源代码
COPY . .

# 构建前端
RUN cd client && npm run build

# 环境变量
ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

CMD ["node", "server/index.js"]
