// Minimal circuit breaker for external services (email, etc.).
// closed -> open after `failureThreshold` consecutive failures;
// open -> half-open after `cooldownMs`; one trial request decides the next state.

export type CircuitState = "closed" | "open" | "half-open";

export interface CircuitBreakerOptions {
  failureThreshold: number;
  cooldownMs: number;
}

export class CircuitBreaker {
  private failures = 0;
  private openedAt: number | null = null;
  private trialInFlight = false;

  constructor(
    readonly name: string,
    private readonly options: CircuitBreakerOptions,
  ) {}

  private currentState(now: number): CircuitState {
    if (this.openedAt === null) return "closed";
    return now - this.openedAt >= this.options.cooldownMs ? "half-open" : "open";
  }

  /** True when a request may be attempted right now. */
  canAttempt(now = Date.now()): boolean {
    const state = this.currentState(now);
    if (state === "closed") return true;
    if (state === "open") return false;
    if (this.trialInFlight) return false;
    this.trialInFlight = true;
    return true;
  }

  onSuccess(): void {
    this.failures = 0;
    this.openedAt = null;
    this.trialInFlight = false;
  }

  /** Records a failure. In half-open state any failure re-opens the circuit immediately. */
  onFailure(now = Date.now()): void {
    const state = this.currentState(now);
    this.failures += 1;
    this.trialInFlight = false;
    if (state === "half-open" || this.failures >= this.options.failureThreshold) {
      this.openedAt = now;
    }
  }

  get state(): CircuitState {
    return this.currentState(Date.now());
  }
}
