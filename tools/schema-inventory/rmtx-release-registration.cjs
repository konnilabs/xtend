'use strict';
// Pure supplement comparison. Authority remains with the engine's branded source/scan context.
const crypto=require('node:crypto'),{isDeepStrictEqual:same}=require('node:util');
const API_VERSION='1.0.0',SCHEMA='xtend.release.rmtx-source-registration.v1';
const FILE='development/rmtx-a06/release-acceptance/source-registration.v1.json';
const specs=Object.freeze([
 Object.freeze({schemaId:'xtend.release.core-evidence.v2',familyId:'xtend.release.core-evidence',version:2,declaration:'contracts/release/core-evidence-v2.schema.json'}),
 Object.freeze({schemaId:'xtend.release.rmtx-qualification-evidence.v1',familyId:'xtend.release.rmtx-qualification-evidence',version:1,declaration:'contracts/release/rmtx-qualification-evidence-v1.schema.json'})
]);
function deepFreeze(value){for(const child of Object.values(value))if(child&&typeof child==='object')deepFreeze(child);return Object.freeze(value);}
// Exact API1 coexistence: every prior release fact and tombstone remains retained.
const RUNTIME_PROFILE_FAMILIES=deepFreeze([
 {
  "familyId": "xtend.maraca.plan-runtime",
  "primaryVersion": 18,
  "profileSelections": {
   "csr": "xtend.maraca.plan-runtime.v17",
   "ssr": "xtend.maraca.plan-runtime.v18"
  },
  "retainedVersions": [
   {
    "lifecycle": {
     "rollout": "complete",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": "sha256:fd3d83b7bb4c402c4581037e379030c499fab6b21d37ee4e49a2f700c9a9976a",
    "schemaId": "xtend.maraca.plan-runtime.v3",
    "version": 3
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": "sha256:21df715444723cc936000ece30ed7654c2c61ffe9332a8e0e6c9872cbdcd1e6d",
    "schemaId": "xtend.maraca.plan-runtime.v4",
    "version": 4
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": "sha256:21df715444723cc936000ece30ed7654c2c61ffe9332a8e0e6c9872cbdcd1e6d",
    "schemaId": "xtend.maraca.plan-runtime.v5",
    "version": 5
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": "sha256:21df715444723cc936000ece30ed7654c2c61ffe9332a8e0e6c9872cbdcd1e6d",
    "schemaId": "xtend.maraca.plan-runtime.v6",
    "version": 6
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": "sha256:87457d057c52ad4ceebd06d0191498bd4e3a8f874b6da89523dde500f3e76e0f",
    "schemaId": "xtend.maraca.plan-runtime.v7",
    "version": 7
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v8",
    "version": 8
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v9",
    "version": 9
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v10",
    "version": 10
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v11",
    "version": 11
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v12",
    "version": 12
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v13",
    "version": 13
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v14",
    "version": 14
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v15",
    "version": 15
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v16",
    "version": 16
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "active"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.plan-runtime.v17",
    "version": 17
   }
  ],
  "tombstones": [
   {
    "rationale": "Retired after xtend.maraca.plan-runtime.v2 became the active major schema; the identifier remains reserved.",
    "schemaId": "xtend.maraca.plan-runtime.v1",
    "version": 1
   },
   {
    "rationale": "Reserved in the Core projection after the generated mirror adopted xtend.maraca.plan-runtime.v3. Original deprecated lifecycle and released fingerprint remain in the unchanged historical inventory; this does not end a public read window.",
    "schemaId": "xtend.maraca.plan-runtime.v2",
    "version": 2
   }
  ],
  "sources": [
   "xtend-maraca/browser-composition-runtime.mjs",
   "xtend-maraca/browser-composition-runtime.d.ts",
   "xtend-maraca/native-managed-integration.mjs",
   "xtend-maraca/native-managed-runtime.mjs",
   "xtend-maraca/native-managed-runtime.d.ts",
   "xtend-maraca/native-managed-ssr-runtime.mjs",
   "xtend-maraca/native-managed-ssr-runtime.d.ts",
   "xtend-maraca/plan-runtime.mjs",
   "xtend-maraca/plan-runtime.d.ts",
   "xtend-maraca/xtension-composition-runtime.mjs",
   "xtend-maraca/xtension-composition-runtime.d.ts"
  ],
  "retainedGovernance": [
   {
    "schemaId": "xtend.maraca.plan-runtime.v3",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v4",
     "replacementDecision": {
      "compatibility": "New major version required for the extended contract; no alias or silent reinterpretation.",
      "rationale": "A02.2 introduces a separately identified contract. Update version guards and consume the documented host/Action/cleanup ports; the published v3 API declaration and all existing authoritative fingerprint sets remain unchanged. See development/rmtx-a02/README.md, sections 7-8."
     }
    },
    "authoritativeFingerprints": [
     "sha256:25f578fcefecc651561f9dfc69dce9ae646cca728fefdb8c8688abb2d07672c2"
    ]
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v4",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v5",
     "replacementDecision": {
      "compatibility": "The A02.2 schema identity remains reserved; current producers use the successor version. The complete v4 runtime declaration remains archived.",
      "rationale": "Explicit A02.3 major transition for Model-owned conditional lifetimes. No legacy schema is expanded under its old identifier."
     }
    },
    "authoritativeFingerprints": [
     "sha256:62c08f3745ee0ba1b374694cce49c50aae84cf7a097a9d3992c8742d25576ca7"
    ]
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v5",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v6",
     "replacementDecision": {
      "compatibility": "The A02.3 identity remains reserved; current producers use the successor major. The complete v5 runtime declaration remains archived.",
      "rationale": "Explicit A02.4 major transition for stable repeated-host identities and keyed Model/intent paths. No legacy schema is expanded under its old identifier."
     }
    },
    "authoritativeFingerprints": [
     "sha256:62c08f3745ee0ba1b374694cce49c50aae84cf7a097a9d3992c8742d25576ca7"
    ]
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v6",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v7",
     "replacementDecision": {
      "compatibility": "The old identity remains reserved. Its API declaration is archived, all existing authoritative/released hashes are preserved, and current producers use the successor major.",
      "rationale": "Explicit A02.5.2 major transition for URL restore and History publication in the shared Maraca queue and View/Props lifetime."
     }
    },
    "authoritativeFingerprints": [
     "sha256:62c08f3745ee0ba1b374694cce49c50aae84cf7a097a9d3992c8742d25576ca7"
    ]
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v7",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v8",
     "replacementDecision": {
      "compatibility": "The full previous data/API contract and every authoritative/released fingerprint remain supported. Legacy/manual callers retain their existing defaults; automatic composition explicitly opts into the successor. No public read window is ended.",
      "rationale": "A04.2 adds automatic regular-build and browser-boot composition with captured manifest identity and ownership-aware asynchronous cleanup. See development/rmtx-a04/integration.md."
     }
    },
    "authoritativeFingerprints": [
     "sha256:763ef4c95e484080a6b226575934237954cb3bd87d18dca9d023037d935b137a"
    ]
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v8",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v13",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v9",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v13",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v10",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v13",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v11",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v13",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v12",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.plan-runtime.v13",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v13",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v14",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v15",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v16",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.plan-runtime.v17",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   }
  ]
 },
 {
  "familyId": "xtend.maraca.xtension-composition-port",
  "primaryVersion": 11,
  "profileSelections": {
   "csr": "xtend.maraca.xtension-composition-port.v10",
   "ssr": "xtend.maraca.xtension-composition-port.v11"
  },
  "retainedVersions": [
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": "sha256:083faf116e2414c51586cb14f3c19903ec6b3a452aec27085b64e994b4889323",
    "schemaId": "xtend.maraca.xtension-composition-port.v1",
    "version": 1
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v2",
    "version": 2
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v3",
    "version": 3
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v4",
    "version": 4
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v5",
    "version": 5
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v6",
    "version": 6
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v7",
    "version": 7
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v8",
    "version": 8
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "deprecated"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v9",
    "version": 9
   },
   {
    "lifecycle": {
     "rollout": "planned",
     "status": "active"
    },
    "releasedFingerprintSetHash": null,
    "schemaId": "xtend.maraca.xtension-composition-port.v10",
    "version": 10
   }
  ],
  "tombstones": [],
  "sources": [
   "xtend-maraca/browser-composition-runtime.mjs",
   "xtend-maraca/browser-composition-runtime.d.ts",
   "xtend-maraca/native-managed-integration.mjs",
   "xtend-maraca/native-managed-runtime.mjs",
   "xtend-maraca/native-managed-runtime.d.ts",
   "xtend-maraca/native-managed-ssr-runtime.mjs",
   "xtend-maraca/native-managed-ssr-runtime.d.ts",
   "xtend-maraca/plan-runtime.mjs",
   "xtend-maraca/plan-runtime.d.ts",
   "xtend-maraca/xtension-composition-runtime.mjs",
   "xtend-maraca/xtension-composition-runtime.d.ts"
  ],
  "retainedGovernance": [
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v1",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.xtension-composition-port.v6",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": [
     "sha256:28c82122611b5ec0a4bf95d414b7d1da0277296851e124815046ff63217b9f50"
    ]
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v2",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.xtension-composition-port.v6",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v3",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.xtension-composition-port.v6",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v4",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.xtension-composition-port.v6",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v5",
    "facts": {
     "aliasOf": null,
     "replacedBy": "xtend.maraca.xtension-composition-port.v6",
     "replacementDecision": {
      "compatibility": "Previous major source profiles, schemas and version-matched factories/manifests remain supported by their existing explicit selection. RMTX profile1 is still the actual default; profiles1/2/3 complete data and factory metadata remain exact. No authority or released fingerprint lock of an earlier schema changes.",
      "rationale": "Explicit syntax4 introduces closed declarative Source4 orchestration, typed native Action inputs and component projections through separately versioned contracts. The older wire contracts remain independently interpreted; no alias or retrospective release claim is inferred. See development/rmtx-a06/orchestration-profile/README.md."
     }
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v6",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v7",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v8",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v9",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   },
   {
    "schemaId": "xtend.maraca.xtension-composition-port.v10",
    "facts": {
     "aliasOf": null,
     "replacedBy": null
    },
    "authoritativeFingerprints": []
   }
  ]
 }
]);
const VALIDATORS=Object.freeze(['tools/schema-inventory/engine.cjs','tools/schema-inventory/rmtx-release-registration.cjs','scripts/release/profile.cjs','scripts/release/github.cjs','scripts/release/core-auth.cjs','scripts/release/core-evidence.cjs','scripts/release/rmtx-core-evidence.cjs','scripts/release/rmtx-qualification.cjs','scripts/release/rmtx-imported-ci.cjs','scripts/release/rmtx-release-contract.cjs']);
const hash=value=>crypto.createHash('sha256').update(value).digest('hex'),unique=rows=>[...new Set(rows)].sort();
const check=(ok,message)=>{if(!ok)throw Error('RMTX source supplement: '+message);};
function draftRuntimeProfiles({inventory,scan,readCurrent}){
 return RUNTIME_PROFILE_FAMILIES.map(spec=>{
  const families=inventory.schemaFamilies.filter(row=>row.familyId===spec.familyId);
  check(families.length===1,'one exact runtime family required: '+spec.familyId);
  const family=families[0],primary={schemaId:spec.profileSelections.ssr,version:spec.primaryVersion,lifecycle:{status:'active',rollout:'planned'},releasedFingerprintSetHash:null};
  const versions=[...spec.retainedVersions,primary];
  const expectedFamily={familyId:spec.familyId,tombstones:spec.tombstones,currentVersion:spec.primaryVersion,activeSchemaId:spec.profileSelections.ssr,versions};
  const actualFamily={...family};delete actualFamily.profileSelections;
  check(same(actualFamily,expectedFamily),'runtime family lifecycle, history or tombstones changed: '+spec.familyId);
  if(Object.hasOwn(family,'profileSelections'))check(same(family.profileSelections,spec.profileSelections),'runtime profile selections differ: '+spec.familyId);
  const members=inventory.entries.filter(row=>row.familyId===spec.familyId);
  check(same(members.map(row=>row.schemaId).sort(),versions.map(row=>row.schemaId).sort()),'exact retained runtime membership required: '+spec.familyId);
  const schemas=versions.map(version=>{
   const stored=members.filter(row=>row.schemaId===version.schemaId),observed=scan.entries.filter(row=>row.schemaId===version.schemaId);
   check(stored.length===1&&observed.length===1,'runtime entry/extraction missing: '+version.schemaId);
   const entry=stored[0],current=observed[0],shapes=current.shapeFingerprints;
   check(entry.version===version.version&&same(entry.lifecycle,version.lifecycle)&&entry.releasedFingerprintSetHash===version.releasedFingerprintSetHash&&entry.shapePolicy.releasedFingerprintSetHash===version.releasedFingerprintSetHash,'retained runtime release facts changed: '+version.schemaId);
   check(same(entry.canonicalDefinition,current.canonicalDefinition)&&same(entry.shapeFingerprints,shapes),'exact current runtime canonical/shapes required: '+version.schemaId);
   const retained=spec.retainedGovernance.find(row=>row.schemaId===entry.schemaId);
   const governance=Object.fromEntries(['aliasOf','replacedBy','replacementDecision','history','releaseHistory'].filter(key=>Object.hasOwn(entry,key)).map(key=>[key,entry[key]]));
   if(retained)check(same(governance,retained.facts),'retained runtime governance or own-presence changed: '+entry.schemaId);
   else check(entry.aliasOf===null&&entry.replacedBy===null&&!entry.replacementDecision,'new runtime cannot invent an alias or replacement: '+entry.schemaId);
   const fingerprints=unique(shapes.map(row=>row.hash)),authorities=unique(shapes.filter(row=>row.authoritative).map(row=>row.hash));
   check(same(entry.shapePolicy.acceptedFingerprints,fingerprints)&&same(entry.shapePolicy.authoritativeFingerprints,authorities),'runtime accepted/authoritative fingerprints changed: '+version.schemaId);
   if(retained)check(same(authorities,retained.authoritativeFingerprints),'retained runtime authority changed: '+entry.schemaId);
   if(version.schemaId===spec.profileSelections.ssr)check(!(entry.history||[]).length&&!(entry.releaseHistory||[]).length&&!(inventory.releaseRecords||[]).some(row=>row.schemaId===entry.schemaId),'new runtime remains honestly unreleased: '+entry.schemaId);
   return{schemaId:entry.schemaId,canonicalDefinition:entry.canonicalDefinition,observedFingerprints:fingerprints,authoritativeFingerprints:authorities,releasedFingerprintSetHash:entry.releasedFingerprintSetHash};
  });
  const paths=unique([...VALIDATORS,...spec.sources,...schemas.flatMap(row=>{const current=scan.entries.find(item=>item.schemaId===row.schemaId);return[...current.usages.flatMap(item=>item.sourcePaths||[]),...current.shapeFingerprints.flatMap(item=>item.sourcePaths||[])];})]);
  return{familyId:spec.familyId,profileSelections:spec.profileSelections,currentVersion:spec.primaryVersion,activeSchemaId:spec.profileSelections.ssr,versions,tombstones:spec.tombstones,schemas,sources:paths.map(path=>({path,sha256:hash(readCurrent(path))}))};
 });
}
function draft({inventory,scan,readCurrent}){
 check(inventory&&scan&&typeof readCurrent==='function','actual current scan, inventory and source reader required');
 const registrations=specs.map(spec=>{
  const found=scan.entries.filter(row=>row.schemaId===spec.schemaId),stored=inventory.entries.filter(row=>row.schemaId===spec.schemaId);
  check(found.length===1&&stored.length===1,'exact new contract missing: '+spec.schemaId);
  const entry=found[0],current=stored[0],canonical={path:spec.declaration,symbol:null,definitionType:'json-schema',role:'definition',visibility:'internal'};
  check(same(entry.canonicalDefinition,canonical)&&same(current.canonicalDefinition,canonical)&&same(current.shapeFingerprints,entry.shapeFingerprints),'current canonical/observed fingerprints differ: '+spec.schemaId);
  const shapes=entry.shapeFingerprints,authorities=shapes.filter(row=>row.authoritative);
  check(authorities.length===1&&authorities[0].completeness==='complete'&&same(authorities[0].sourcePaths,[spec.declaration])&&JSON.parse(readCurrent(spec.declaration)).$id===spec.schemaId,'one complete current formal authority required: '+spec.schemaId);
  const fingerprints=unique(shapes.map(row=>row.hash)),authoritative=authorities.map(row=>row.hash).sort();
  check(same(current.shapePolicy.acceptedFingerprints,fingerprints)&&same(current.shapePolicy.authoritativeFingerprints,authoritative),'exact current accepted and authoritative fingerprint sets required: '+spec.schemaId);
  check(current.familyId===spec.familyId&&current.version===spec.version&&current.aliasOf===null&&current.replacedBy===null&&!current.replacementDecision&&same(current.lifecycle,{status:'active',rollout:'planned'})&&current.releasedFingerprintSetHash===null&&current.shapePolicy.releasedFingerprintSetHash===null&&!(current.history||[]).length&&!(current.releaseHistory||[]).length&&!(inventory.releaseRecords||[]).some(row=>row.schemaId===spec.schemaId),'new contracts remain honestly unreleased: '+spec.schemaId);
  const sourcePaths=unique([...VALIDATORS,spec.declaration,...entry.usages.flatMap(row=>row.sourcePaths||[]),...shapes.flatMap(row=>row.sourcePaths||[])]);
  return{schemaId:spec.schemaId,familyId:spec.familyId,version:spec.version,canonicalDefinition:canonical,observedFingerprints:fingerprints,authoritativeFingerprints:authoritative,releasedFingerprintSetHash:null,sources:sourcePaths.map(path=>({path,sha256:hash(readCurrent(path))}))};
 });
 return{schema:SCHEMA,apiVersion:API_VERSION,status:'proposal-only-not-authorized',publicationGuardRetired:false,registrations,runtimeProfiles:draftRuntimeProfiles({inventory,scan,readCurrent})};
}
function validate(document,context){
 check(document&&document.schema===SCHEMA&&document.apiVersion===API_VERSION&&document.status==='reviewed-current-source'&&document.publicationGuardRetired===false,'pending or unreviewed versioned registration');
 const expected=draft(context);expected.status='reviewed-current-source';
 check(same(document,expected),'exact reviewed declarations, validators or fingerprints differ');
 const {inventory}=context;
 const legacy=inventory.entries.filter(row=>row.schemaId==='xtend.release.core-evidence.v1');
 check(legacy.length===1&&legacy[0].canonicalDefinition?.path==='contracts/release/core-evidence-v1.schema.json'&&legacy[0].releasedFingerprintSetHash===null&&same(legacy[0].lifecycle,{status:'active',rollout:'planned'})&&!legacy[0].aliasOf&&!legacy[0].replacedBy&&!(legacy[0].history||[]).length&&!(legacy[0].releaseHistory||[]).length,'retained Core v1 release facts changed');
 const expectedFamily={familyId:'xtend.release.core-evidence',tombstones:[],currentVersion:2,activeSchemaId:'xtend.release.core-evidence.v2',versions:[1,2].map(version=>({schemaId:`xtend.release.core-evidence.v${version}`,version,lifecycle:{status:'active',rollout:'planned'},releasedFingerprintSetHash:null}))};
 const families=inventory.schemaFamilies.filter(row=>row.familyId===expectedFamily.familyId);
 check(families.length===1&&same(families[0],expectedFamily),'exact retained v1/current v2 family required');
 const next=inventory.schemaFamilies.filter(row=>row.familyId===specs[1].familyId);
 check(next.length===1&&same(next[0],{familyId:specs[1].familyId,tombstones:[],currentVersion:1,activeSchemaId:specs[1].schemaId,versions:[{schemaId:specs[1].schemaId,version:1,lifecycle:{status:'active',rollout:'planned'},releasedFingerprintSetHash:null}]}),'exact first qualification family required');
 for(const spec of RUNTIME_PROFILE_FAMILIES){const family=inventory.schemaFamilies.find(row=>row.familyId===spec.familyId);check(same(family.profileSelections,spec.profileSelections),'reviewed explicit runtime profile selections required: '+spec.familyId);}
 return{schemaIds:specs.map(row=>row.schemaId),registrationSha256:hash(Buffer.from(JSON.stringify(document))),runtimeProfiles:document.runtimeProfiles.map(row=>({familyId:row.familyId,profileSelections:row.profileSelections,currentVersion:row.currentVersion,primaryVersion:row.currentVersion,activeSchemaId:row.activeSchemaId})),released:false,publicationGuardRetired:false};
}
module.exports=Object.freeze({API_VERSION,SCHEMA,FILE,specs,RUNTIME_PROFILE_FAMILIES,VALIDATORS,draft,validate});
