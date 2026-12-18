# TypeScript — 4 Cheezain Jo Tumhe Aani Chahiye (Hinglish)

> TypeScript = JavaScript + type labels. Browser/Node ultimately **JavaScript** hi chalata hai. Tumhe poora code likhna nahi aata chahiye — bas itna samajh lo ki tum code *padh* aur *samjha* sako.

---

## 1. `interface` = object ka "shape" (formula)

```ts
interface EndpointRecord {
  id: string;
  name: string;
  rateLimitPerSec: number;
  enabled: boolean;
}
```

**Matlab:** "EndpointRecord me id string, name string, rateLimitPerSec number, enabled boolean hona chahiye."
Agar koi galat type de (`enabled: "yes"`) to build se pehle error dikhega. Ye bug rokta hai.

**Tumhare project me:** `backend/src/models/Endpoint.ts`, `WebhookEvent.ts`.

---

## 2. `type` = allowed values ki list

```ts
type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
type EventStatus = 'PENDING' | 'RETRYING' | 'DELIVERED' | 'DEAD_LETTER';
```

**Matlab:** circuit ka state sirf in 3 me se ek ho sakta hai. `'BROKEN'` likho to error.

---

## 3. `async / await` = "pehle kaam ho, phir aage badho"

```ts
const event = await storeService.getEventById(eventId);
if (!event) return;
```

**Matlab:** DB se event lo — jab tak na mile, aage mat badho. JavaScript me ye Promise ke through hota hai; `await` se code seedha padhne wala lagta hai.

**Tumhare project me:** queue delivery, HMAC verify, AI diagnosis — sab async hain.

---

## 4. `?:` aur `| null` = "ho bhi sakta hai, nahi bhi"

```ts
lastError?: string | null;
nextRetryAt?: Date | null;
```

**Matlab:** field optional hai (`?`), aur agar hai to string ya null ho sakta hai. Isliye code me `event.lastError || 'Unknown'` likha hota hai — safe fallback.

---

## Interview me kaise bolein?

> "TypeScript ka use isliye kiya kyunki webhooks me event aur endpoint ka shape complex hota hai — types se galat status ya missing field build time par pakad jati hai. Runtime par ye plain JavaScript hi hai, isliye Vercel/Render par asani se chal gaya."

## Kaise practice karein? (30 min)

1. Upar ke 4 examples padho.
2. `backend/src/services/rateLimiter.ts` kholo — `checkRateLimit(endpointId: string, limitPerSec: number): Promise<boolean>` wali line dekho: input ke types aur return type (`Promise<boolean>` = async true/false).
3. `frontend/src/types.ts` kholo — dashboard ke saare data shapes wahin hain.

Bas itna kaafi hai. Baaki code main sambhalunga. 💪
