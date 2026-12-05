# SupDance OAuth 授权界面源码

此目录归档 SupDance 站外 OpenID 与 MCP 授权页的定版源码，包含 OpenID 模板与样式、issuer 样式补丁、交互脚本及应用/用户图标映射。

授权页由独立 OpenID 和 MCP issuer 服务渲染。此目录不接入 `web/` 或 `backend/`，也不会因合并而改变线上服务。

`openid/` 保存账号授权模板、八语言菜单与点击反馈脚本；根目录的 issuer 文件保存应用标识和样式补丁源。`assets/` 记录受信任的应用图标与站点头像预设映射。

本仓库只保存源码。生成后的 issuer bundle、生产发布清单及远程部署/回滚脚本不纳入此目录；发布仍须走独立授权的发行流程。OpenID checker 运行时需由 OpenID 服务提供其 EJS 依赖。

issuer 补丁脚本只处理调用者指定的本地文件；请在隔离副本上运行并检查输出。本源码归档不替代对五个 issuer 在线会话头像、客户端识别或授权流程的验收。
