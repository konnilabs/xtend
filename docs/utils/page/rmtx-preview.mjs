import { createMaracaNativeManagedRuntime, nativeViewRuntimePort, createNativeFabric } from '../../generated/rmtx-playground/runtime.mjs';

/** Native CSR preview: its own root, Controller and Fabric; borrowed scheduler. */
export async function createRmtxPlaygroundPreview({ root, plan, scheduler, moduleApis, ensureTags, documentTarget, windowTarget, onPending = () => {} }) {
  if (plan?.schema !== 'xtend.maraca.build-plan.v12') throw new TypeError('The playground requires an RMTX profile 8 plan.');
  const fabric = createNativeFabric();
  const controller = moduleApis.surfaceController.createSurfaceController({ managerId: `docs-rmtx-${root.id}` });
  let runtime, disposal;
  try { runtime = createMaracaNativeManagedRuntime({
    plan, root, scheduler, fabric, surfaceController: controller,
    nativeViewRuntimePort, moduleApis, documentTarget, windowTarget,
    componentRegistry: {
      async ensureTags(tags) { await ensureTags(tags); },
      async hydrate(_root, tags, metadata = {}) {
        await ensureTags(tags);
        for (const target of metadata.targets || []) {
          if (!nativeViewRuntimePort.resolveManagedComponent(target)) throw new Error('Native preview target has no managed owner.');
        }
      }
    },
    nativeComponentPorts: {
      dispatch(capability, _args, lease) {
        if (!lease.isCurrent() || !lease.isActive()) throw new Error('Native preview owner is stale.');
        // Missing host services are explicit diagnostics, never Classic fallback.
        throw new Error(`The browser preview has no host service for ${capability}. Use a local RMTX project.`);
      }
    },
    viewProjectionPort: moduleApis.viewProjection.createRmtMaracaViewProjectionAdapter({ root, documentTarget, windowTarget }),
    ownsViewProjectionPort: true
  }); } catch (error) {
    controller.dispose(); fabric.dispose(); throw error;
  }
  function dispose() {
    if (!disposal) disposal = (async () => {
      try { await runtime.dispose(); await runtime.whenXTensionsIdle(); }
      finally { controller.dispose(); fabric.dispose(); }
    })();
    return disposal;
  }
  onPending({ dispose });
  try { await runtime.boot(); await runtime.whenXTensionsIdle(); }
  catch (error) { await dispose(); throw error; }
  return Object.freeze({ snapshot: runtime.snapshot, dispatchCommand: runtime.dispatchCommand, whenXTensionsIdle: runtime.whenXTensionsIdle, dispose });
}
