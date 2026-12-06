/** Gateways supported out of the box. `custom` = any gateway that signs with an HMAC header. */
export type ProviderName = 'razorpay' | 'cashfree' | 'phonepe' | 'stripe' | 'custom';

/** Unified payment status across gateways. */
export type PaymentStatus = 'success' | 'failed' | 'pending' | 'refunded' | 'unknown';

/** What Pay Guard did with a delivery. */
export type Outcome =
  | 'processed' // signature OK, handler succeeded
  | 'duplicate' // already processed — handler NOT called again
  | 'invalid_signature' // rejected before your handler ran
  | 'handler_error' // your handler threw
  | 'timeout' // your handler took longer than handlerTimeoutMs
  | 'retrying' // Pro: queued for automatic retry
  | 'recovered'; // Pro: a retry (or status check) succeeded

export type Headers = Record<string, string | string[] | undefined>;

/** One webhook delivery, normalised to the same shape for every gateway. */
export interface PayEvent {
  /** Gateway event id (used for duplicate blocking). */
  id: string;
  provider: ProviderName;
  /** e.g. payment.captured, PAYMENT_SUCCESS_WEBHOOK, payment_intent.succeeded */
  eventType: string;
  orderId: string | null;
  paymentId: string | null;
  /** Major units (rupees, dollars). */
  amount: number | null;
  currency: string | null;
  status: PaymentStatus;
  /** Time your handler took, in ms (0 when it never ran). */
  latencyMs: number;
  /** When Pay Guard received it (epoch ms). */
  timestamp: number;
  outcome: Outcome;
  attempts: number;
  /** One plain-English sentence explaining what happened. */
  insight: string;
  error?: string;
  /** The gateway payload with card / UPI / contact details masked. */
  payload: unknown;
}

/** The event your handler receives. */
export interface WebhookContext {
  event: PayEvent;
  /** Parsed body as the gateway sent it (unmasked — it is only in memory for this call). */
  body: unknown;
  /** True when the call comes from a replay or an automatic retry. */
  replay: boolean;
}

export type WebhookHandler = (ctx: WebhookContext) => unknown | Promise<unknown>;

/** Secrets per gateway. Provide only the ones you use. */
export interface ProviderSecrets {
  razorpay?: { webhookSecret: string };
  cashfree?: { secretKey: string; toleranceSec?: number };
  phonepe?: { saltKey: string; saltIndex: string | number };
  stripe?: { endpointSecret: string; toleranceSec?: number };
  custom?: CustomHmacConfig;
}

export interface CustomHmacConfig {
  secret: string;
  /** Header that carries the signature, e.g. "x-signature". */
  header: string;
  algorithm?: 'sha256' | 'sha512' | 'sha1';
  encoding?: 'hex' | 'base64';
  /** Text before the signature in the header, e.g. "sha256=". */
  prefix?: string;
  /** Dot paths into the JSON body. */
  paths?: Partial<Record<'id' | 'eventType' | 'orderId' | 'paymentId' | 'amount' | 'currency' | 'status', string>>;
  /** Set true if `amount` is in minor units (paise / cents). */
  amountInMinorUnits?: boolean;
}

export interface AlertConfig {
  /** Slack incoming-webhook URL. */
  slackWebhookUrl?: string;
  /** Discord webhook URL. */
  discordWebhookUrl?: string;
  /** Which outcomes trigger an alert. Default: invalid_signature, handler_error, timeout. */
  on?: Outcome[];
}

export interface RetryConfig {
  /** Default 5. */
  maxAttempts?: number;
  /** First wait in ms; doubles each time. Default 2000. */
  baseDelayMs?: number;
  /** Optional: ask the gateway for the real status when retries run out. Return the status you found. */
  statusCheck?: (event: PayEvent) => Promise<PaymentStatus>;
}

export interface PayGuardOptions {
  secrets: ProviderSecrets;
  /** Pro key: SPREAD-PRO-<payload>.<signature>. Without it you get the Free tier. */
  licenseKey?: string;
  /** Pro only: events kept in memory. Free is fixed at 50. Default 10,000. */
  maxEvents?: number;
  /** A handler slower than this gets a "slow" insight. Default 3000 ms. */
  slowMs?: number;
  /** A handler slower than this counts as a timeout. Default 10,000 ms. */
  handlerTimeoutMs?: number;
  /** Optional: save events to this JSON file and load them on restart. */
  persistPath?: string;
  /** Diagnostics endpoint for the dashboard. */
  diagnostics?: {
    /** Bearer token. Without it, only requests from this machine are answered. */
    token?: string;
    /** Extra origins allowed to read diagnostics (pay.spreadapps.in and localhost:4200 are always allowed). */
    allowedOrigins?: string[];
    /** Path prefix. Default /__spread-pay */
    basePath?: string;
  };
  /** Pro only. */
  autoRetry?: RetryConfig | boolean;
  /** Pro only. */
  alerts?: AlertConfig;
  /** Override the public key used to check licenses (tests / self-hosted licensing). */
  licensePublicKey?: string;
}

export interface LicenseInfo {
  valid: boolean;
  plan: 'free' | 'pro';
  email?: string;
  /** Epoch seconds; undefined = lifetime. */
  expiresAt?: number;
  reason?: string;
}

export interface ProviderStats {
  total: number;
  success: number;
  failed: number;
  duplicates: number;
  invalidSignatures: number;
  recovered: number;
  p95LatencyMs: number;
  avgLatencyMs: number;
}

export interface Diagnostics {
  version: string;
  plan: 'free' | 'pro';
  generatedAt: number;
  bufferSize: number;
  totals: ProviderStats & { successRate: number };
  providers: Partial<Record<ProviderName, ProviderStats>>;
  insights: string[];
  events: PayEvent[];
}
