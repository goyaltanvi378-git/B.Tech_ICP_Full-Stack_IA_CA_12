# 🏢 AssetSquare
### Own More. Invest Smarter.

**A Fractional Real Estate Investment Platform**

AssetSquare is a web-based fractional real estate investment platform designed to make premium real estate investment more accessible. It enables users to explore commercial properties, invest through fractional ownership, monitor their portfolios, and manage investment-related transactions through a centralized platform.

The platform provides dedicated experiences for investors, brokers, and administrators, bringing property discovery, investment management, wallet operations, and portfolio tracking together.

---

## 🌟 Project Overview

Traditional real estate investment often requires substantial capital and involves complex property acquisition processes.

AssetSquare aims to simplify property investment through fractional ownership, allowing eligible investors to participate in property investments by purchasing fractional units, subject to platform rules and availability.

The platform provides:

- Property discovery and exploration.
- Fractional investment management.
- Investor portfolio tracking.
- Wallet and transaction management.
- Property funding progress monitoring.
- Broker and enquiry management.
- Administrative property and user management.

---

## ✨ Key Features

### 🏠 Property Marketplace
- Explore listed investment properties.
- Search properties by name and location.
- Filter by property type, price, funding status, and other available criteria.
- View detailed property information.
- Track property funding progress.
- View unit pricing and availability.

### 💰 Fractional Investment
- Select available investment units.
- Review investment summaries.
- Calculate investment amounts.
- View ownership percentages.
- Validate investment eligibility.
- Track investment history.

### 📊 Investor Dashboard
- Total invested amount.
- Estimated portfolio value.
- Total payouts.
- Overall portfolio ROI.
- Number of invested properties.
- Portfolio allocation charts.
- Investment performance visualizations.
- Property-wise ownership details.

### 👛 Digital Wallet
- View wallet balance.
- Add funds through supported payment integration.
- View transaction history.
- Submit withdrawal requests.
- Track payout records.
- Monitor transaction statuses.

### 🤝 Broker Module
- Broker dashboard.
- Manage assigned enquiries and leads.
- Track enquiry status.
- Access property-related information.
- Manage investor enquiries.

### 🛡️ Admin Dashboard
- Manage platform users.
- Manage brokers.
- Review property submissions.
- Approve or reject properties.
- Monitor investments.
- Manage withdrawal requests.
- View platform statistics.

### 🔔 Notifications
- Investment updates.
- Payment notifications.
- Property status updates.
- Payout notifications.
- Enquiry-related notifications.

---

## 👥 User Roles

| Role | Responsibilities |
|---|---|
| Investor | Explore properties, invest, manage wallet and track portfolio |
| Broker | Manage assigned leads and property enquiries |
| Admin | Manage users, properties, approvals and platform operations |

Role-based access control ensures that users can access only the functionalities permitted for their roles.

---

## 🛠️ Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- Tailwind CSS
- shadcn/ui
- React Router DOM
- Axios
- TanStack Query
- React Hook Form
- Zod
- Recharts
- Lucide React
- React Hot Toast

### Backend
- Node.js
- Express.js
- JavaScript
- REST API
- JWT Authentication
- bcryptjs

### Database
- MongoDB
- Mongoose

### Payment Integration
- Razorpay Test Mode (where configured)

### Development Tools
- Git
- GitHub
- VS Code
- Postman
- MongoDB Compass

---

## 🏗️ System Architecture

AssetSquare follows a client-server architecture.

```text
                 ASSETSQUARE PLATFORM
                         |
              +----------+----------+
              |                     |
         FRONTEND                BACKEND
          React.js              Node.js
           Vite                 Express.js
              |                     |
              |                  REST APIs
              |                     |
              +------ Axios --------+
                                    |
                            Authentication
                               JWT / RBAC
                                    |
                             Business Logic
                                    |
                              MongoDB
                                    |
                         Mongoose Models
                                    |
              +---------------------+----------------+
              |              |              |        |
           Users         Properties     Investments Wallet
              |              |              |        |
           Brokers       Enquiries       Payouts  Transactions
              |
            Admin
```

The frontend communicates with the backend through REST APIs. The backend handles authentication, authorization, database operations, investment validation, and financial calculations.

---

## 📁 Project Structure

```text
AssetSquare/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   │   ├── ui/
│   │   │   ├── common/
│   │   │   ├── property/
│   │   │   ├── charts/
│   │   │   └── tables/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── layouts/
│   │   ├── pages/
│   │   │   ├── public/
│   │   │   ├── investor/
│   │   │   ├── broker/
│   │   │   ├── admin/
│   │   │   └── auth/
│   │   ├── routes/
│   │   ├── services/
│   │   └── utils/
│   ├── .env.example
│   └── package.json
│
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── models/
│   │   ├── controllers/
│   │   ├── services/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── scripts/
│   ├── tests/
│   ├── docs/
│   ├── .env.example
│   └── package.json
│
└── README.md
```

*Folder names may vary depending on the final implementation.*

---

## ⚙️ Installation & Setup

### Prerequisites

Make sure the following are installed:

- Node.js (LTS)
- npm
- MongoDB
- Git

### 1. Clone the Repository

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
cd AssetSquare
```

### 2. Backend Setup

```bash
cd backend
npm install
```

Create a `.env` file in the backend directory.

```env
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/assetsquare
JWT_SECRET=your_secure_jwt_secret
CLIENT_URL=http://localhost:5173

RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
```

Configure your MongoDB connection and required environment variables.

### 3. Start the Backend

```bash
npm run dev
```

Backend API:

```text
http://localhost:5000/api/v1
```

### 4. Frontend Setup

Open a new terminal:

```bash
cd frontend
npm install
```

Create a `.env` file in the frontend directory.

```env
VITE_API_URL=http://localhost:5000/api/v1
```

### 5. Start the Frontend

```bash
npm run dev
```

Open the local development URL provided by Vite, usually:

```text
http://localhost:5173
```

**Note:** Run database seed commands only if a seed script is available in the backend package configuration. Refer to the backend README for the exact command.

---

## 🔌 API Integration

AssetSquare uses REST APIs for communication between the frontend and backend.

**Base URL:**

```text
http://localhost:5000/api/v1
```

Main API modules:

| Module | Purpose |
|---|---|
| Authentication | Registration, login and user sessions |
| Users | Profile and user management |
| Properties | Property discovery and management |
| Investments | Investment and ownership management |
| Wallet | Wallet balance and operations |
| Portfolio | Investor portfolio analytics |
| Transactions | Transaction history |
| Payouts | Payout management |
| Brokers | Broker and lead management |
| Admin | Administrative operations |
| Notifications | User notifications |
| Enquiries | Property enquiry management |

Refer to the backend API documentation for exact endpoint paths, request bodies and response formats.

---

## 🔄 Property Lifecycle

AssetSquare supports the following property lifecycle:

```text
DRAFT
  |
  v
PENDING_APPROVAL
  |
  v
LIVE
  |
  v
FUNDED
  |
  v
HOLDING
  |
  v
SOLD
```

Additional statuses:

- REJECTED
- CANCELLED

Property status transitions are controlled by backend business rules and user permissions.

---

## 🔐 Security & Validation

The platform incorporates security practices such as:

- Password hashing.
- JWT-based authentication.
- Role-based authorization.
- Protected application routes.
- Server-side request validation.
- Backend-controlled investment calculations.
- Wallet balance validation.
- Transaction consistency checks.
- Environment variable protection.

Financial operations are validated by the backend rather than relying on frontend calculations.

---

## 📱 Responsive Design

AssetSquare is designed to provide a consistent experience across:

- Desktop
- Laptop
- Tablet
- Mobile devices

The interface focuses on clear property presentation, accessible navigation, and intuitive investment workflows.

---

## 🚀 Future Scope

Potential future enhancements include:

- Advanced property analytics.
- Enhanced investment reporting.
- Real-time notification delivery.
- Cloud-based property document storage.
- Advanced broker analytics.
- Additional payment gateway capabilities.
- Automated payout reporting.
- Enhanced portfolio insights.

---

## 👨‍💻 Team Contributions

This project is developed collaboratively by a team of three developers.

| Team Member | Responsibility |
|---|---|
| Person 1 | Backend Development, Database, Investment and Wallet Services |
| Person 2 | Frontend Development, UI/UX and API Integration |
| Person 3 | Authentication, Broker Module, Admin Module and Deployment |

---

## ⚠️ Disclaimer

AssetSquare is an academic project developed as part of the PS12 project requirements.

The platform's demonstration data, simulated transactions, and test payment integrations are intended for development and educational purposes.

Displayed financial projections or estimated returns are not guarantees of actual investment performance.

This project does not claim regulatory approval or authorization to offer real-world investment products.

---

## 📌 Project Information

**Project Name:** AssetSquare  
**Tagline:** Own More. Invest Smarter.  
**Project Type:** Fractional Real Estate Investment Portal  
**Architecture:** MERN Stack  
**Database:** MongoDB  
**Development:** Academic Team Project

---

### Built with 💙 by Team AssetSquare

**Own More. Invest Smarter.**
