// Cordis 4.3 exports Context through a barrel, while its service mixins
// augment the class in ./context.ts. Link the two declaration surfaces.
import { Context as Cordis } from '@deepseek-ai/cordis'
type NativeContext = InstanceType<typeof Cordis>
declare module '@deepseek-ai/cordis' {
  interface Context extends NativeContext {}
}
