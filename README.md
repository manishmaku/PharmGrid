# PharmGrid — Medicine Supply Intelligence Platform

PharmGrid is an AI-powered medicine supply-chain intelligence platform built to prevent essential medicine stockouts, minimize expiry wastage, and coordinate cross-facility inventory redistribution before shortages occur.

## Core Capabilities

1. **Predictive Stockout Intelligence** — Analyses 14-day historical consumption trends and lot-level inventory across facilities to calculate weighted burn rates, days of cover, and projected depletion dates.
2. **Medicine Expiry Intelligence** — Compares batch shelf life against local facility consumption rates (FEFO) to flag units likely to expire unused and recommend transfers, priority dispensing, or vendor credit returns.
3. **Smart Resource Redistribution** — Matches surplus or expiring lots at donor facilities with shortage-risk facilities while enforcing safety-stock buffers, cold-chain (`2-8°C`) compatibility, expiry absorption windows, and inter-facility courier constraints.
4. **Intelligent Procurement Planning** — Generates lead-time-aware purchase order recommendations when network-wide stock falls below replenishment thresholds and no internal surplus is available.
5. **AI Decision Intelligence** — Uses Gemini (`gemini-4-hydrogen`) via server-side API routes to synthesize root-cause explanations, quantify risk reduction across facilities, and answer operational supply-chain questions grounded in live inventory state.

## Running Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file based on `.env.example` and set your Gemini API key:
   ```env
   GEMINI_API_KEY="your_api_key_here"
   ```
3. Start the full-stack development server on port 3000:
   ```bash
   npm run dev
   ```
4. Run automated tests:
   ```bash
   npm test
   ```
5. Build for production:
   ```bash
   npm run build
   npm start
   ```
