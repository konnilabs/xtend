# Learn RMTX

RMTX is the preferred entry for new declarative XTend applications in 0.9.1. Write `.rmtx` using TSX-compatible grammar and qualified `RMT.Program` operators. RMT Model owns business state, Actions process user intent, and Maraca connects the application to Kernel, Fabric and native components.

## Choose a delivery path

Choose RMTX to declare views together with orchestration. Its grammar is not an executable React template: closed operators and expression rules are checked before building. React and Vue remain explicit XTensions behind a provider boundary. HTML/JavaScript applications can continue using [XTend Classic](./xtend-classic.md).

## Learning sequence

1. Create a small application with the [Quick Start](./rmtx-quick-start.md).
2. Connect state, actions and native events with the [Authoring Guide](./rmtx-authoring.md).
3. Check operators and profiles in the [Language reference](./rmtx-reference.md).
4. Use the [native component catalog](./rmtx-native-components.md).
5. Connect existing sources through [mixed projects](./rmtx-projects.md).
6. Add [SSR and resume](./rmtx-ssr-resume.md) when needed.

## Try it in the browser

The [Playground](./learn-rmt-playground.md) starts with RMTX profile 8 and a native CSR preview. Its examples cover text, actions, conditional views and typed repeat keys. The preview has its own root and releases its resources when leaving. Framework providers and custom filesystem imports belong in a local project.

## Existing Classic applications

[Learn RMT Classic](./learn-rmt.md) continues to explain `.rmt`. Existing Classic articles, technical `vnext-*` exports and compiler wire identifiers retain their meaning. A new RMTX frontend does not require migrating working Classic sources.
