import type {RmtMotionPolicyReadPort} from '@ccslabs/xtend/rmt/motion-policy-runtime';
import type {PageResourceCachePolicy} from '@ccslabs/xtend/rmt/page-client';
import type {MaracaPageClient} from './page-client.js';
import type {MaracaRemoteSurfaceBinding} from './remote-surface.js';
export function startMaracaPageApplication(configuration:{motionPolicy?:RmtMotionPolicyReadPort;fetch?:typeof fetch;resourceCache?:PageResourceCachePolicy;applicationKey:string;navigationAction?:string;viewTransitions?:boolean; publicKey:JsonWebKey & {kid:string}; events?:Readonly<Record<string,unknown>>[]; maraca?:Readonly<Record<string,unknown>>;remoteSurfaces?:MaracaRemoteSurfaceBinding[]}):Promise<MaracaPageClient>;
