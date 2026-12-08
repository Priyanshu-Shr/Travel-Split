# ✈️ TripSplit — Travel Together, Split Smarter

\<p align="center">   \<strong>Plan the journey. Share the expenses. Forget the calculations.\</strong> \</p>

\<p align="center">   A collaborative travel planning and expense management platform designed to make group trips simpler, fairer, and hassle-free. \</p>

\<p align="center">
&#x20; \<img src="[https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)" />
&#x20; \<img src="[https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black](https://img.shields.io/badge/React-19-61DAFB?logo=react\&logoColor=black)" />
&#x20; \<img src="[https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript\&logoColor=white)" />
&#x20; \<img src="[https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white](https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini\&logoColor=white)" />
\</p>

\<p align="center">
&#x20; \*\*Built for GDG IIT Patna × Hack2Skill Hackathon\*\*
\</p>

---

## 🌍 About TripSplit

Managing shared expenses during group trips can get complicated. Different people pay for different things, friends join or leave midway, and calculating who owes whom becomes a headache.

**TripSplit solves this with a centralized platform for collaborative trip planning, smart expense splitting, and simplified debt settlement.**

## 🚀 Live Demo

<p align="center">
  **🌐 Experience TripSplit Live**
</p>

<p align="center">
  [**Visit TripSplit →**]((https://roammatees.netlify.app/))
  [**Visit TripSplit →**]()
</p>

Explore the platform, create trips, manage shared expenses, and experience smarter group travel management.

## ✨ Key Features

## ✨ Key Features

- 🗺️ **Trip Planning:** Create trips, plan multi-stop routes, and invite friends using unique join codes.
- 💰 **Smart Expense Splitting:** Split expenses equally, by percentage, exact amounts, or shares.
- ⚖️ **Fair Expense Allocation:** Automatically handles late joiners and early leavers.
- 🔄 **Minimum Debt Settlement:** Minimizes the number of transactions required to settle group debts.
- 🤖 **AI Travel Assistant:** Gemini-powered travel stop suggestions.
- 📊 **Budget Tracking:** Monitor spending, forecast expenses, and view financial analytics.
- 📱 **UPI Integration:** Generate payment QR codes and share settlement details.
- 🌙 **Additional Features:** Authentication, real-time collaboration, activity feeds, dark mode, and Trip Wrapped summaries.

## 🧠 Technical Highlights

TripSplit uses deterministic algorithms for financial accuracy.

- **Largest Remainder Method:** Ensures fair distribution of expenses without floating-point errors.
- **Bitmask Dynamic Programming:** Finds optimized debt settlements by identifying zero-sum groups.
- **Expense Eligibility:** Ensures members only pay for expenses during their participation period.
- **Concurrency Control:** Uses atomic transactions and version-based updates to maintain data consistency.

## 🛠️ Tech Stack

| Technology              | Purpose               |
| ----------------------- | --------------------- |
| Next.js 16, React 19    | Frontend & backend    |
| TypeScript              | Application logic     |
| Tailwind CSS            | Styling               |
| SQLite / Supabase       | Database              |
| Gemini API              | AI travel suggestions |
| Leaflet & OpenStreetMap | Route planning        |
| Recharts                | Financial analytics   |
| Vitest                  | Unit testing          |

## 🏗️ Architecture

```text
       Next.js Frontend
              |
       API Route Handlers
              |
       Validation (Zod)
              |
       -----------------
       |               |
  Finance Engine   Database
       |           SQLite /
  Split Logic      Supabase
  Balance Logic
  Settlement
       |
  Final Balances
```

## 🚀 Getting Started

**1. Clone the repository**

```bash
git clone https://github.com/Priyanshu-Shr/Travel-Split.git
cd Travel-Split
```

**2. Install dependencies**

```bash
npm install
```

**3. Configure environment variables**

Create a `.env.local` file using `.env.example` as a reference.

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
GEMINI_API_KEY=
NEXT_PUBLIC_APP_URL=
```

**4. Start the development server**

```bash
npm run dev
```

Visit `http://localhost:3000`.

To run tests:

```bash
npm test
```

## 🎮 Try the Demo

Explore the pre-filled **Rajasthan Trip** demo featuring a six-day journey:

Delhi → Jaipur → Ajmer → Pushkar → Udaipur.

Switch between different demo users to explore expense splitting, member eligibility, balances, and settlements.

## 🤖 AI & Financial Accuracy

Gemini is used for travel recommendations, not financial calculations. All expense splitting, balance calculations, and debt settlements are handled by deterministic TypeScript algorithms.

---

## 🎯 Our Goal

To make group travel more transparent and stress-free by combining collaborative planning, intelligent expense management, and algorithmic fairness.

**Built with ❤️ for GDG IIT Patna × Hack2Skill Hackathon.**

⭐ If you like the project, consider giving the repository a star!

[View GitHub Repository](https://github.com/Priyanshu-Shr/Travel-Split)
