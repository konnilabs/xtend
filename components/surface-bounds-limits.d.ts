import type {XtendSurfaceBounds} from './xsurfacemanager-controller.js';
export declare const SURFACE_BOUNDS_LIMITS_API_VERSION: '1.0.0';
export declare const SURFACE_BOUNDS_LIMITS_SCHEMA: 'xtend.surface.bounds-limits.v1';
export interface SurfaceBoundsLimits {readonly schema: typeof SURFACE_BOUNDS_LIMITS_SCHEMA; readonly maxWidth?: number; readonly maxHeight?: number;}
export declare function constrainSurfaceBounds(bounds: XtendSurfaceBounds, input?: Partial<XtendSurfaceBounds> & {maxWidth?: number; maxHeight?: number}, retained?: SurfaceBoundsLimits): {bounds: XtendSurfaceBounds; limits: Readonly<SurfaceBoundsLimits>};
