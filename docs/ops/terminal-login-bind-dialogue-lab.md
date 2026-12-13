# 终端登录 → 绑定数字人 → 对话（device-lab 操作清单）

更新时间：2026-11-05 10:36 Asia/Shanghai  
主机：HK `8.217.93.71`（`device-lab.openbot.love`）  
样例 MAC：`80:f1:b2:d2:eb:fb` / Client-Id：`45081946-8ea4-4e54-99aa-303e1a092f77`  
**勿 PROMOTE；勿对已绑定 MAC 乱 curl OTA（会轮转 ctok）。**

## 当前双平面（split planes）

| 平面 | 作用 | 当前身份 |
|------|------|----------|
| **ControlPlane / OTA+WS**（`claw4-lab.sqlite`） | 设备认领、发 ctok、Voice WS 鉴权 | `digitalHumanId=dh-claw4-lab`，`aref_a5df7f11-…` v1 |
| **Aliyun stub grant / LIVE 对话**（`claw4-live.env` → HK:8787→Aliyun:8788） | consent→exchange→纵向回合；身份来自 grant | `agt-daniel-hhd-gmail-com-nchn5ey`，`userSubject=user-prod`，`tenantId=001`，`gatewayAgentId=agt-daniel-…` |

固件无用户 OAuth / 登录 UI。Lab「用户登录 stand-in」= 控制台用 consent Basic 做 **consent + PKCE exchange**，把 grant 写入 `claw4-live.env`，再让 claw4-lab 读 EnvironmentFile 做 live 对话。

ASR/TTS：均为 `reference-http`（ASR `127.0.0.1:8801/asr`，TTS `127.0.0.1:8800/tts`）。

## CLI / ensureLabDeviceBound 结论（2026-11-05 10:36 已落地）

- `ensureLabDeviceBound(plane, deviceId, { digitalHumanId? })` 可覆盖 DH；默认 `dh-claw4-lab`。
- `claw4-lab-cli` 已支持 **`--digital-human-id <id>`** 与短旗 **`--dh <id>`**（仅作用于 `--bind-device`）。
- **未传 `--dh`**：已有绑定仍走 `issueConnectionCredential` **早返回，不改 DH**（当前样例 MAC 保持 `dh-claw4-lab`）。
- **传了 `--dh` 且与当前绑定 DH 相同**：早返回，提示「DH 已一致，未 rebind」。
- **传了 `--dh` 且与当前不同**：调用已有 `ControlPlane.rebind`（须带 assistant profile）→ 新 `authorizationRef` / `bindingVersion++` → **ctok 失效**。  
  设备必须 **退出聊天 → 自行 OTA/重连 → 再进聊天**；**禁止**运维代 curl 绑定 MAC 的 OTA。
- 对话身份仍以 stub grant（`claw4-live.env`）为准；ControlPlane DH 与 stub DH **不必**强行对齐，除非验收强制。
- Mac 源仓与 HK `/opt/openbot-device-lab/src` 镜像均已 patch；**未**为本次改动 restart `openbot-claw4-lab`（运行中进程仍是旧 argv；新旗在下次启动/一次性 CLI 生效）。

### 用法

```bash
cd /opt/openbot-device-lab/src
# 安全：只 bind / 确认已存在（不改 DH）——与 systemd ExecStart 一致
npm run claw4-lab -- --voice-ws wss://device-lab.openbot.love/ \
  --ota-listen 127.0.0.1:8002 --voice-listen 127.0.0.1:8791 \
  --state /opt/openbot-device-lab/var/claw4-lab.sqlite \
  --bind-device 80:f1:b2:d2:eb:fb

# 危险窗口：显式改 ControlPlane DH（会 invalidate ctok；勿对现网样例 MAC 执行）
# npm run claw4-lab -- ... --bind-device 80:f1:b2:d2:eb:fb \
#   --digital-human-id agt-daniel-hhd-gmail-com-nchn5ey
# 等价短旗：--dh agt-daniel-hhd-gmail-com-nchn5ey
```

**推荐日常路径**：只刷新 stub grant（`claw4-live-exchange.py`），**不要** ControlPlane rebind。

## Stub 数字人（Aliyun `stub-clients.json`）

可用 DH：

1. `agent-demo-1`（user-demo / tenant-demo / gateway `demo-agent-1`）
2. `agent-demo-2`（同上 / `demo-agent-2`）
3. **`agt-daniel-hhd-gmail-com-nchn5ey`**（displayName 高级秘书；**userSubject=`user-prod`**；**tenantId=`001`**；**gatewayAgentId=`agt-daniel-hhd-gmail-com-nchn5ey`**）

consent 客户端 `consent-sim` 的 `allowedDigitalHumanIds` 已包含上述三者。  
2026-11-05 实测：对 MAC→`agt-daniel-…` 可 **consent 201 + exchange 200**；旧 grant 在 mint 新 grant 后仍可读 B1（旧 grant 未立即作废）。写入 env 后需 **restart claw4-lab** 才会加载新 EnvironmentFile（**会打断现网 WS**）。

## 推荐操作顺序（Anna / device-sdk）

### A. 日常联调（保持 ControlPlane 不动）

1. 确认隧道：`systemctl status openbot-stub-tunnel`（8787→Aliyun 8788）。
2. 确认 ASR/TTS 与 claw4-lab：`systemctl status openbot-lab-asr openbot-lab-edgetts openbot-claw4-lab`；启动横幅应为 `ASR/TTS: reference-http / reference-http`。
3. **需要刷新用户身份 / grant 时**（当前 grant 仍有效则可跳过）：

```bash
# 会写 claw4-live.env（已补上 ASR 行）；然后重启会断 WS
python3 /opt/openbot-device-lab/secrets/claw4-live-exchange.py
systemctl restart openbot-claw4-lab
# 设备侧：退出聊天再进（或等其自行 OTA/重连）；勿额外 curl 绑定 MAC 的 OTA
```

4. 设备进「聊天」App 说话；看：
   - `device-lab` access：`POST /xiaozhi/ota/` + `GET /` → **101**
   - `/opt/openbot-device-lab/logs/lab-asr.err.log`：真机音频应出现 `POST /asr`
   - `/opt/openbot-device-lab/logs/claw4-lab.err.log`：OTA 签发；VOICE-DIAG 视实现/日志级别（2026-11-05 ASR 切换后 err 仍无 VOICE-DIAG 行）
   - TTS：`lab-edgetts` / 喇叭出声

### B. 若必须 ControlPlane DH = agt-daniel（不推荐，除非验收强制）

1. 先完成 A 的 grant 刷新。  
2. 实现 CLI `--digital-human` 或一次性 node 脚本调用 `plane.rebind` + 新 assistant。  
3. 接受 **ctok 轮转**：通知测试方退出聊天 → 设备主动 OTA → 再进聊天。  
4. **禁止** 运维代 curl 该 MAC 的 OTA。

## 2026-11-05 10:15 CST 后日志摘要

- `10:15:18` lab-asr 启动；`10:15:59` claw4-lab 重启，横幅 `ASR/TTS: reference-http / reference-http`。
- `10:19:53` 真机 OTA `metalio-claw-4/2.0.51` → token issued（err.log）。
- `10:21:01` nginx `GET /` **101**（`113.84.8.27`）→ **ASR 切换后设备已重连**。
- lab-asr 有探活/探针 `POST /asr` 200；**未见** claw4-lab 的 VOICE-DIAG / dialogue / TTS 回合证据（需测试方在聊天内再说话一轮）。
- 本轮**未**改 ControlPlane bind、**未**覆盖 `claw4-live.env`、**未** restart（避免打断 10:21 WS）；仅 patch 了 exchange 脚本以免下次刷新丢掉 ASR。

## 红线

- 不 PROMOTE / 不碰生产 gateway 切流。  
- 不对绑定 MAC curl OTA。  
- ControlPlane rebind 前先书面确认「可接受设备重 OTA」。  
- exchange 后必须确认 `claw4-live.env` 仍含 `OPENBOT_ASR_*`（脚本已补）。

## 2026-11-05 10:36 CST 路径健康（只读）

- `claw4-live.env`：stub `http://127.0.0.1:8787`；`azr_*` grant 在；`STUB_ID`/`GATEWAY_AGENT=agt-daniel-hhd-gmail-com-nchn5ey`；ASR/TTS=`reference-http`；**无** `OPENBOT_DEVICE_DH_TEST_MODE`。
- HK stub tunnel `GET /healthz` ok；B1 `GET /api/integrations/v1/digital-humans/agt-daniel-…` **200**（未销毁 grant）。
- claw4-lab 日志自 10:21：**无** `dialogue_unavailable` / grant / stub 错误行（err 仅历史 OTA issued；journal 因 file logging 为空）。
- Aliyun gateway `18789` healthz/readyz ok；`chatCompletions` 已 enable。
  - `POST /v1/chat/completions` `model=openclaw` → **401** `missing-provider-auth`：`No API key found for provider "openai"`（auth store `.../agents/main/agent/openclaw-agent.sqlite`；`models.json` providers 为空）。
  - `model=openclaw/agt-daniel-hhd-gmail-com-nchn5ey` → **400** `Unknown agent`（gateway 仅有 agent `main`；stub 容器 `OPENBOT_DEVICE_DH_AGENT_ID=main`）。
- **可听多轮的精确 blocker**：Aliyun gateway agent `main` **未配置 openai（或 DeepSeek 等）provider API key**；即便 ASR→stub→gateway 通，completions 也无法生成可 TTS 的回复。
- 另：Aliyun 上有第二个 gateway 启动循环在抢锁（systemd Restart），主进程 pid 仍 healthy；与缺 key 正交，但噪音大。

### 测试方建议动作

1. 设备 **退出「聊天」再进入**（触发 WS 重连；勿运维 curl 绑定 MAC OTA）。
2. 说话一轮；看 lab-asr `POST /asr`、claw4-lab 是否 live 回合、喇叭 TTS。
3. 若仍无回复：运维先在 Aliyun 为 `main` 配好 openai/DeepSeek key（或把 stub `gatewayAgentId` 指到已有鉴权的 agent），再重试；**现阶段不要**对 `80:f1:b2:d2:eb:fb` 做 ControlPlane `--dh` rebind。

