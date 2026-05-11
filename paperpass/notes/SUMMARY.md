# PaperPass (paperpass.com) 侦察报告

## 目标概述
- **站点**: https://www.paperpass.com
- **业务**: 论文查重 + AIGC检测 + 论文降重
- **框架**: Yii2 PHP + jQuery 3.2.1 + Vue 2
- **CDN**: 阿里云 (OSS 直传, aliyungf_tc cookie)

## 安全评估

| 维度 | 评级 | 说明 |
|------|------|------|
| JS混淆 | 无 | 全部明文,未压缩 |
| 反调试 | 无 | 无debugger/devtools检测 |
| 自定义签名 | 无 | 无sign/token/hmac |
| API鉴权 | Session | PHPSESSID + Yii2 CSRF |
| WAF | 弱 | 无CF/5s盾,curl直通 |
| 验证码 | TencentCaptcha | appid=2022033193,仅登录需要 |

**总体难度: 极低。唯一卡点是 TencentCaptcha + 登录session。**

## 接口清单

### 无需登录

| # | 接口 | 方法 | 参数 | 说明 | DB ref |
|---|------|------|------|------|--------|
| 1 | `/api/paper/get-upload-sign` | POST | ext, title, file_size | 返回OSS签名凭证 | [req#1] |
| 2 | `{end_point}` (OSS) | POST multipart | key,policy,signature等+file | 文件直传阿里云 | - |
| 3 | `/api/paper/parse` | POST | key, method=sign | 解析文件内容/字数 | [req#7] |
| 4 | `/weixinmp/site/get-login-qr` | POST | - | 获取微信登录QR | [req#1] |
| 5 | `/weixinmp/site/get-login-status` | POST | ticket | 轮询扫码状态 | [req#2] |

### 需要登录 (PHPSESSID)

| # | 接口 | 方法 | 参数 | 说明 |
|---|------|------|------|------|
| 6 | `/panel/index/submit-papers-key` | POST | _csrf, SubmitKeyPaperForm[*] | 提交查重/AIGC检测 |
| 7 | `/panel/index/submit-papers-published-key` | POST | _csrf, SubmitKeyPaperForm[*] | 已发表论文检测 |
| 8 | `/panel/index` | GET | - | 用户面板(查重结果) |

### 登录接口

| # | 接口 | 方法 | 参数 | 验证码 |
|---|------|------|------|--------|
| 9 | `/api/sms/login` | POST | phone, captcha | TencentCaptcha |
| 10 | `/api/user/sms-login` | POST | phone_num, verify_code, captcha | TencentCaptcha |
| 11 | `/site/login-by-ajax` | POST | phone_num, password, captcha | TencentCaptcha |

## 提交表单字段 (SubmitKeyPaperForm)

```
_csrf               Yii2 CSRF token (from meta tag)
[title]             论文标题 (≤60字)
[author]            作者 (≤15字)
[checkType]         'free' | 'ultimate'
[paperType]         'file' | 'text'
[officeKey]         file_key (file模式) | '' (text模式)
[content]           论文文本 (text模式, 300-150000字)
[isReduce]          '1' (含降重) | '0'
[couponId]          优惠券ID
[captcha]           验证码 (可能为空)
[channel]           'aigc' (AIGC检测) | 'submit' (普通查重)
```

## OSS签名结构

```json
{
  "object_key": "original_file_tmp/2026/5/11/<uuid>.docx",
  "policy": "<base64 JSON policy>",
  "signature": "<HMAC-SHA256>",
  "signature_version": "OSS4-HMAC-SHA256",
  "credential": "LTAI4GERusmM2M2Lx3irbb55/YYYYMMDD/cn-hangzhou/oss/aliyun_v4_request",
  "date": "YYYYMMDDTHHMMSSZ",
  "end_point": "https://file.paperpass.com",
  "file_key": "<uuid>"
}
```

- 签名有效期: ~2分钟 (from policy expiration)
- 文件大小限制: ≤30MB
- 支持格式: .doc, .docx, .pdf

## 攻击面与利用路径

### 路径1: 微信扫码自动登录 (推荐)
1. POST `/weixinmp/site/get-login-qr` → ticket
2. 展示QR或用微信API扫码
3. 轮询 `get-login-status` 3s间隔
4. 成功后获得 PHPSESSID
5. 用session提交检测

### 路径2: 批量上传+解析 (无需登录)
- `/api/paper/get-upload-sign` + OSS upload + `/api/paper/parse`
- 可以无限上传解析论文内容,获取字数统计
- 但无法提交检测获取结果

### 路径3: TencentCaptcha 对抗
- AppID: `2022033193`
- 前端降级逻辑: `terror_1001_<appid><timestamp>` + `@<random>`
- 服务端会验证 ticket 有效性,fake ticket 不通过
- 需要: 打码平台 / 协议层还原 / 复用有效ticket

## 第三方依赖
- 腾讯天御 TencentCaptcha (appid: 2022033193)
- 阿里云 OSS (cn-hangzhou, AccessKey: LTAI4GERusmM2M2Lx3irbb55)
- 微信公众平台 (扫码登录)
- 诸葛io (zhuge.js)
- CNZZ / 百度统计 / Bing UET

## 复现命令
```bash
# 上传+解析 (无需登录)
python3 paperpass/replay/paperpass_aigc_check.py --file paper.docx --upload-only

# 微信登录
python3 paperpass/replay/paperpass_aigc_check.py --login

# 完整AIGC检测 (需session)
python3 paperpass/replay/paperpass_aigc_check.py --session <PHPSESSID> --file paper.docx --channel aigc --check-type free
```

## 风控边界
- 无明显 rate limit (未触发 429)
- OSS 签名每次请求新生成,不可复用
- 文件上传无去重检测 (同一文件可重复上传)
- PHPSESSID 有效期未测 (需持续登录态验证)
