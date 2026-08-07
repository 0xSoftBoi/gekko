# Gekko

Greed is good.

Gekko is a local-first financial agent: one interface that understands your financial world, reasons with whatever model is best for the job, and can act only inside permissions you control.

> Models get better. Models get smaller. Hardware gets better. Intelligence moves on-device. Your context, permissions, and financial history should remain yours.

That is the product thesis. Gekko is the durable harness around replaceable intelligence.

## What Gekko is

- **One agent, not a model picker.** Local and cloud models implement the same interface; inference is a hidden implementation detail.
- **Local-first, not local-only.** Private context can stay on-device. Cloud inference is an explicit routing choice, never an invisible fallback.
- **Financially native, not crypto-native.** Users talk about goals, cash, risk, companies, opportunities, and decisions. Rails such as Suwappu sit behind capabilities.
- **A committee when useful, not a committee UI.** Quant, macro, forensic, valuation, and risk methodologies become skills or temporary subagents that Gekko can invoke.
- **Deterministic authority.** A model may research, calculate, recommend, or prepare. Any capability marked `execute` must cross a non-model authority gate before its code can run.
- **Outcome-aware.** The long-term state machine is intent -> plan -> authorization -> execution -> reconciliation, so Gekko learns from what actually happened rather than what it claimed would happen.

The architecture is inspired by the durable, model-agnostic harness direction of [Prime Agent](https://github.com/PrimeIntellect-ai/prime-agent), with a stricter boundary for money: model execution context is never itself financial authority.

## First slice

`@gekko/core` is the intentionally small foundation:

1. a provider-neutral model interface;
2. an OpenAI-compatible adapter that can point at local servers such as Ollama, LM Studio, or vLLM as well as cloud gateways;
3. typed financial capabilities labeled `read`, `prepare`, or `execute`;
4. a fail-closed authority gate for `execute` capabilities; and
5. a bounded tool loop that treats model output as untrusted input.

There is deliberately no wallet, swap, brokerage, or money-moving implementation in this first slice. Those become adapters behind the authority boundary, never powers granted directly to a model.

## Mobile

`apps/mobile` is the first Gekko client: a single conversation surface with no model picker, token balance, or crypto-native navigation. On compatible Apple devices it calls Apple's Foundation Models framework through a tiny Expo native module, while the TypeScript harness remains responsible for capability validation and authority.

The native adapter uses guided generation to normalize the on-device model into Gekko's provider-neutral turn format. Financial tools still execute in `@gekko/core`; the native model only requests them. The first `financial_snapshot` capability is intentionally read-only and reports `not_connected` until real account connectors are wired in, preventing the model from inventing personal balances.

Apple model availability is checked at runtime. The app does not silently send a prompt to a cloud provider when the on-device model is unavailable.

Because the Foundation Models bridge is custom native code, use an iOS development build rather than Expo Go:

```bash
npm install
cd apps/mobile
npx expo prebuild
npx expo run:ios --device
```

See Apple's [Foundation Models framework](https://developer.apple.com/documentation/foundationmodels) and Expo's [native module guide](https://docs.expo.dev/modules/get-started/) for the underlying platform APIs.

## Development

Requires Node.js 24+.

```bash
npm install
npm run check
```
