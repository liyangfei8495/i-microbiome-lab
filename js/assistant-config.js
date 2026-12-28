// AI 助手端点配置：部署 Cloudflare Worker 后填入 https://<worker>.<account>.workers.dev
// 留空时继续使用纯站内检索；端点不可用时自动降级，不影响浏览。
window.__LAB_AI_CONFIG__ = { endpoint: '' };
