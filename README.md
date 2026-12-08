# ✈️ TripSplit — Travel Together, Split Smarter

**Plan the journey. Share the expenses. Forget the calculations.**

A collaborative travel planning and expense management platform designed to make group trips simpler, fairer, and hassle-free.

[![Live Demo](https://img.shields.io/badge/Live-Demo-brightgreen)](https://roammatees.netlify.app/)
![Next.js](https://img.shields.io/badge/Next.js-16-black?logo=nextdotjs)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Gemini AI](https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white)

**Built for GDG IIT Patna × Hack2Skill Hackathon**

## 🚀 Live Demo

**[🌐 Visit TripSplit →](https://roammatees.netlify.app/)**

Explore the platform, create trips, manage shared expenses, and experience smarter group travel management.

## 🌍 About TripSplit

TripSplit helps groups plan trips, track shared expenses, and calculate who owes whom. It simplifies expense management so everyone can focus on enjoying the journey.

## ✨ Key Features

- **Trip Planning:** Create trips and manage members.
- **Smart Expense Splitting:** Divide expenses fairly among participants.
- **Flexible Expense Allocation:** Handle members joining late or leaving early.
- **Minimum Debt Settlement:** Reduce the number of transactions required to settle balances.
- **AI Travel Assistant:** Get AI-powered travel recommendations using Gemini.
- **Budget Tracking:** Monitor expenses and trip budgets.
- **UPI Integration:** Make settling expenses easier.
- **Collaboration:** Keep trip members updated with shared activity information.

## 🧠 Technical Highlights

- Fair expense distribution using the **Largest Remainder Method**.
- Debt simplification to minimize settlement transactions.
- Expense eligibility based on trip participation.
- TypeScript-based financial calculations for consistent results.

## 🛠️ Tech Stack

| Technology | Purpose |
|---|---|
| Next.js & React | Frontend and application framework |
| TypeScript | Application logic |
| Tailwind CSS | Styling |
| SQLite / Supabase | Data storage |
| Gemini API | AI travel assistance |
| Leaflet & OpenStreetMap | Maps |
| Recharts | Data visualization |
| Vitest | Testing |

## 🏗️ Architecture

```text
             TripSplit
                 |
       Next.js Application
                 |
      ---------------------
      |         |         |
   Trips     Expenses    AI
      |         |         |
      ---------------------
                 |
       Database & Services
                 |
       Expense Calculations
                 |
        Debt Settlement
```

## ⚙️ Getting Started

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

Create a `.env.local` file in the project root and add the environment variables required by your configuration.

```env
GEMINI_API_KEY=your_gemini_api_key
```

Add your database credentials as required by your setup.

**4. Start the development server**

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## 🎯 Our Goal

To make group travel easier by combining smart expense management, fair calculations, and AI-powered assistance in one platform.

---

**Made with ❤️ by Team TripSplit**

[Live Website](https://roammatees.netlify.app/) · [GitHub Repository](https://github.com/Priyanshu-Shr/Travel-Split)
