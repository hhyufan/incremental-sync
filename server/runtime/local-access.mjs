import { randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

/** 只允许建立在本机回环接口上的连接，兼容 IPv6 双栈监听器。 */
function loopback(address = '') {
  return address === '::1' || /^(?:::ffff:)?127\./.test(address);
}

/** 按监听端口发布本次进程的临时凭据，不写入远程访问密钥或插件配置。 */
export function registerLocalAccess(server, enabled) {
  if (!enabled) return () => false;
  const secret = randomBytes(32).toString('hex');
  const directory = join(homedir(), '.mokidown', 'services', 'mokidown.incremental-sync');
  let file;

  /** 只移除自己发布的凭据，避免快速重启时误删新服务的注册。 */
  function cleanup() {
    process.off('exit', cleanup);
    if (!file) return;
    try {
      if (readFileSync(file, 'utf8') === secret) unlinkSync(file);
    } catch {
      // 进程异常退出留下的旧值会由下次监听替换，旧值无法访问新进程。
    }
    file = undefined;
  }

  server.once('listening', () => {
    const address = server.address();
    if (!address || typeof address === 'string') return;
    if (!loopback(address.address) && !['0.0.0.0', '::'].includes(address.address)) return;
    const destination = join(directory, `${address.port}.key`);
    const temporary = `${destination}.${process.pid}.${randomBytes(8).toString('hex')}`;
    try {
      mkdirSync(directory, { recursive: true, mode: 0o700 });
      writeFileSync(temporary, secret, { flag: 'wx', mode: 0o600 });
      renameSync(temporary, destination);
      file = destination;
      server.once('close', cleanup);
      process.once('exit', cleanup);
    } catch {
      try { unlinkSync(temporary); } catch { /* 文件可能尚未创建。 */ }
      console.warn(`Cannot register local port ${address.port}. Manual authentication is still available.`);
    }
  });

  /** 代理转发、浏览器跨域请求和其他端口的凭据不得使用本机自动连接。 */
  return function isLocalRequest(req) {
    const token = req.headers['x-mokidown-local'];
    if (!file || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return false;
    if (!loopback(req.socket.remoteAddress) || !loopback(req.socket.localAddress)) return false;
    if (req.headers.authorization || req.headers.origin ||
        Object.keys(req.headers).some((name) => /^(forwarded$|x-forwarded-|cf-|x-real-ip$)/.test(name))) return false;
    return timingSafeEqual(Buffer.from(secret), Buffer.from(token));
  };
}
