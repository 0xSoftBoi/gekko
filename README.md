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

## Development

Requires Node.js 24+.

```bash
npm install
npm run check
```
