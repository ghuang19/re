#!/usr/bin/env python3
"""
PaperPass AIGC Check - Full Replay Script
==========================================
Site: https://www.paperpass.com
业务: 论文查重 + AIGC检测 (free版/旗舰版)

流程:
  1. GET CSRF token from /aigc page
  2. POST /api/paper/get-upload-sign → OSS签名凭证
  3. POST OSS endpoint → 上传文件
  4. POST /api/paper/parse → 解析字数
  5. POST /panel/index/submit-papers-key → 提交检测 (需登录)

关键发现:
  - Step 1-4 无需登录,无需验证码
  - Step 5 需要 PHPSESSID (通过微信扫码/手机短信获取)
  - 无自定义签名/加密,纯session鉴权
  - TencentCaptcha appid=2022033193 (仅登录时需要,提交不需要)
  - channel='aigc' for AIGC检测, channel='submit' for 普通查重

使用:
  python3 paperpass_aigc_check.py --session <PHPSESSID> --file paper.docx [--check-type free|ultimate]
"""

import requests
import json
import os
import sys
import time
import argparse
import re


class PaperPassClient:
    BASE = 'https://www.paperpass.com'
    UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36'

    def __init__(self, session_id=None):
        self.s = requests.Session()
        self.s.headers['User-Agent'] = self.UA
        if session_id:
            self.s.cookies.set('PHPSESSID', session_id, domain='www.paperpass.com')
        self.csrf_token = None
        self.file_key = None

    def get_csrf(self):
        """获取CSRF token (从AIGC页面)"""
        r = self.s.get(f'{self.BASE}/aigc')
        m = re.search(r'csrf-token"\s+content="([^"]+)"', r.text)
        if m:
            self.csrf_token = m.group(1)
            return self.csrf_token
        raise Exception("Failed to get CSRF token")

    def get_upload_sign(self, filename, filesize):
        """获取OSS上传签名 (无需登录)"""
        ext = filename.rsplit('.', 1)[-1].lower()
        r = self.s.post(f'{self.BASE}/api/paper/get-upload-sign', data={
            'ext': ext,
            'title': filename,
            'file_size': str(filesize)
        })
        resp = r.json()
        if resp['code'] != 0:
            raise Exception(f"get-upload-sign failed: {resp}")
        return resp['data']

    def upload_to_oss(self, filepath, sign_data):
        """上传文件到阿里云OSS (无需登录)"""
        filename = os.path.basename(filepath)
        with open(filepath, 'rb') as f:
            files = {'file': (filename, f, 'application/octet-stream')}
            data = {
                'key': sign_data['object_key'],
                'policy': sign_data['policy'],
                'success_action_status': '200',
                'x-oss-signature-version': sign_data['signature_version'],
                'x-oss-credential': sign_data['credential'],
                'x-oss-date': sign_data['date'],
                'Content-Disposition': f"attachment;filename={filename};filename*=utf-8''{filename}",
                'x-oss-signature': sign_data['signature'],
            }
            r = self.s.post(sign_data['end_point'], data=data, files=files)
            if r.status_code != 200:
                raise Exception(f"OSS upload failed: {r.status_code} {r.text}")
        return True

    def parse_file(self, file_key):
        """解析已上传文件 (无需登录)"""
        r = self.s.post(f'{self.BASE}/api/paper/parse', data={
            'key': file_key,
            'method': 'sign'
        })
        resp = r.json()
        if resp.get('status') != 0:
            raise Exception(f"parse failed: {resp}")
        self.file_key = file_key
        return resp['data']

    def submit_check(self, title='', author='', check_type='free', channel='aigc', reduce_repeat=True):
        """提交检测 (需要登录session)
        
        check_type: 'free' (免费版) | 'ultimate' (旗舰版)
        channel: 'aigc' (AIGC检测) | 'submit' (普通查重)
        """
        if not self.csrf_token:
            self.get_csrf()
        if not self.file_key:
            raise Exception("No file uploaded yet")

        r = self.s.post(f'{self.BASE}/panel/index/submit-papers-key', data={
            '_csrf': self.csrf_token,
            'SubmitKeyPaperForm[title]': title or '未命名论文',
            'SubmitKeyPaperForm[author]': author or '佚名',
            'SubmitKeyPaperForm[checkType]': check_type,
            'SubmitKeyPaperForm[fileKey]': self.file_key,
            'SubmitKeyPaperForm[reduceRepeat]': '1' if reduce_repeat else '0',
            'SubmitKeyPaperForm[channel]': channel,
        }, allow_redirects=False)

        if r.status_code == 302:
            location = r.headers.get('Location', '')
            if 'login' in location:
                return {'success': False, 'error': 'Session expired or not logged in', 'redirect': location}
            return {'success': True, 'redirect': location}
        return {'success': r.status_code == 200, 'status': r.status_code, 'body': r.text[:500]}

    def full_check(self, filepath, title=None, author='', check_type='free', channel='aigc'):
        """完整流程: 上传 → 解析 → 提交"""
        filename = os.path.basename(filepath)
        filesize = os.path.getsize(filepath)
        
        print(f"[1/5] Getting CSRF token...")
        self.get_csrf()
        print(f"  ✓ CSRF: {self.csrf_token[:20]}...")

        print(f"[2/5] Getting upload sign for {filename} ({filesize} bytes)...")
        sign = self.get_upload_sign(filename, filesize)
        print(f"  ✓ file_key: {sign['file_key']}")
        print(f"  ✓ endpoint: {sign['end_point']}")

        print(f"[3/5] Uploading to OSS...")
        self.upload_to_oss(filepath, sign)
        print(f"  ✓ Upload complete")

        print(f"[4/5] Parsing file...")
        parse_data = self.parse_file(sign['file_key'])
        print(f"  ✓ Content length: {parse_data.get('contentLenght', '?')} chars")
        print(f"  ✓ Preview: {parse_data.get('content', '')[:100]}...")

        print(f"[5/5] Submitting {channel} check (type={check_type})...")
        result = self.submit_check(
            title=title or filename.rsplit('.', 1)[0],
            author=author,
            check_type=check_type,
            channel=channel
        )
        if result.get('success'):
            print(f"  ✓ Submitted! Redirect: {result.get('redirect')}")
        else:
            print(f"  ✗ Failed: {result}")
        
        return result

    def get_wechat_qr(self):
        """获取微信登录QR码"""
        r = self.s.post(f'{self.BASE}/weixinmp/site/get-login-qr')
        data = r.json()
        if data['code'] == 0:
            ticket = data['data']['ticket']
            return {
                'ticket': ticket,
                'qr_url': f"https://mp.weixin.qq.com/cgi-bin/showqrcode?ticket={ticket}",
            }
        raise Exception(f"QR code failed: {data}")

    def poll_login_status(self, ticket, timeout=120):
        """轮询微信登录状态"""
        start = time.time()
        while time.time() - start < timeout:
            r = self.s.post(f'{self.BASE}/weixinmp/site/get-login-status', data={'ticket': ticket})
            data = r.json()
            if data['code'] == 0 and data['data'].get('status'):
                return {
                    'success': True,
                    'jump_url': data['data'].get('jump-url'),
                    'is_new_user': data['data'].get('is_new_user'),
                    'session': self.s.cookies.get('PHPSESSID'),
                }
            time.sleep(3)
        return {'success': False, 'error': 'timeout'}


def main():
    parser = argparse.ArgumentParser(description='PaperPass AIGC Check Replay')
    parser.add_argument('--session', '-s', help='PHPSESSID cookie value')
    parser.add_argument('--file', '-f', help='File to check (.doc/.docx/.pdf)')
    parser.add_argument('--title', '-t', help='Paper title')
    parser.add_argument('--author', '-a', default='', help='Paper author')
    parser.add_argument('--check-type', choices=['free', 'ultimate'], default='free')
    parser.add_argument('--channel', choices=['aigc', 'submit'], default='aigc',
                        help='aigc=AIGC检测, submit=普通查重')
    parser.add_argument('--login', action='store_true', help='Start WeChat QR login flow')
    parser.add_argument('--upload-only', action='store_true', help='Only upload and parse (no login needed)')
    args = parser.parse_args()

    client = PaperPassClient(session_id=args.session)

    if args.login:
        print("Starting WeChat QR login...")
        qr = client.get_wechat_qr()
        print(f"QR URL: {qr['qr_url']}")
        print("Scan with WeChat, waiting...")
        result = client.poll_login_status(qr['ticket'])
        if result['success']:
            print(f"Login success! PHPSESSID={result['session']}")
            print(f"Jump URL: {result['jump_url']}")
        else:
            print("Login timeout")
        return

    if args.file:
        if not os.path.exists(args.file):
            print(f"File not found: {args.file}")
            sys.exit(1)

        if args.upload_only:
            # Upload + parse only (no login needed)
            print("Upload-only mode (no login required)")
            client.get_csrf()
            sign = client.get_upload_sign(os.path.basename(args.file), os.path.getsize(args.file))
            client.upload_to_oss(args.file, sign)
            data = client.parse_file(sign['file_key'])
            print(json.dumps(data, ensure_ascii=False, indent=2))
        else:
            client.full_check(args.file, title=args.title, author=args.author,
                            check_type=args.check_type, channel=args.channel)
    else:
        parser.print_help()


if __name__ == '__main__':
    main()


# --- Text-based submit (alternative to file upload) ---
# Submit with raw text content:
# SubmitKeyPaperForm[paperType] = 'text'
# SubmitKeyPaperForm[content] = <论文文本, 300-150000字>
# SubmitKeyPaperForm[officeKey] = '' (empty for text mode)
