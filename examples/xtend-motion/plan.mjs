// The standalone example reads the same data source as the Maraca build.
import input from './orbit.motion.json' with { type: 'json' };
import { validateMotionScenePlan } from '../../xtend-motion/scene-plan.js';
export const [plan] = validateMotionScenePlan(input).scenes;
