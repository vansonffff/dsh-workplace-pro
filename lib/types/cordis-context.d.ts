import { Context as Cordis } from '@deepseek-ai/cordis';
type NativeContext = InstanceType<typeof Cordis>;
declare module '@deepseek-ai/cordis' {
    interface Context extends NativeContext {
    }
}
export {};
