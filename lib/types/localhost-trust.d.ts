/** localhost HTTP 信任边界：宿主认证之外，拒绝非本机对端和浏览器跨站请求。 */
import type { IncomingMessage } from 'node:http';
export declare function localhostRequestRejection(request: IncomingMessage): number | undefined;
