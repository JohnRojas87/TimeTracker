# Time & Payment Tracker ⏱️💸

A modern, glassmorphic web application built to help freelancers and contractors seamlessly track working hours, automatically calculate taxes, and maintain cloud-synced records of earnings.

## Features
- **Live Punch Clock**: Clock in and out with real-time tracking, or manually log exact times and dates.
- **Dynamic Tax Calculation**: Automatically deducts FICA (SS & Medicare) and custom Federal/State taxes, showing you the exact Net Pay.
- **Cloud Synchronized**: Powered by **Google Firebase / Cloud Firestore** to ensure your data stays unified and up-to-date across all your devices simultaneously. 
- **Weekly Summaries**: A dedicated intelligent dashboard tab that automatically groups loose entries into organized Monday-Sunday work weeks, giving you actionable insights into hours worked per week.
- **Bulk Payout Processing**: Review daily breakdowns inside the Weekly Modal and mark entire weeks as "Paid" with a single click, automatically balancing your Unpaid Gross dashboard metrics!
- **Sleek UI/UX**: Custom glassmorphic design utilizing vanilla CSS backdrop-filters optimized for dark-mode. 

## Technology Stack
- **Frontend**: HTML5, Vanilla JavaScript, CSS3
- **Build Tool**: Vite (Lightning-fast dev server and bundler)
- **Database/Backend**: Google Firebase (Cloud Firestore SDK)

## Local Development 

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Configure Firebase**:
   Navigate to `src/firebase.js` and ensure your unique `firebaseConfig` object corresponding to your Google Firebase project is securely established.

3. **Start the development server**:
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173` in your browser.

4. **Build for Production**:
   ```bash
   npm run build
   ```
   This will generate a minified and optimized `dist/` folder ready for deployment.

## Deployment 🚀
This project is an entirely static Single-Page Application (SPA) driven by a Firebase cloud backend, meaning it can be effortlessly hosted on any static hosting environment for free:
- **Vercel** (Recommended): Connect your GitHub repository, set Build Command to `npm run build` and Output Directory to `dist`.
- **Netlify**: Operates with the exact same zero-config ease-of-use as Vercel. 
- **GitHub Pages**: You can serve the optimized `/dist/` branch directly.

## License
This project is open-source and available under the [MIT License](LICENSE).
