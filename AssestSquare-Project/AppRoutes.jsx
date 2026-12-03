import { Routes, Route } from 'react-router-dom';
import PublicLayout from '@/layouts/PublicLayout';
import InvestorLayout from '@/layouts/InvestorLayout';
import ProtectedRoute from './ProtectedRoute';
import Landing from '@/pages/public/Landing';
import Marketplace from '@/pages/public/Marketplace';
import PropertyDetail from '@/pages/public/PropertyDetail';
import Login from '@/pages/public/Login';
import Signup from '@/pages/public/Signup';
import { Forbidden, NotFound } from '@/pages/public/AuthStub';
import Dashboard from '@/pages/investor/Dashboard';
import Portfolio from '@/pages/investor/Portfolio';
import Checkout from '@/pages/investor/Checkout';
import Wallet from '@/pages/investor/Wallet';
import Kyc from '@/pages/investor/Kyc';
import Enquiries from '@/pages/investor/Enquiries';
import Notifications from '@/pages/investor/Notifications';

// Broker (/broker/*) and Admin (/admin/*) routes are owned by Person 3 — add them here when ready.
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="signup" element={<Signup />} />
      <Route element={<PublicLayout />}>
        <Route index element={<Landing />} />
        <Route path="properties" element={<Marketplace />} />
        <Route path="properties/:id" element={<PropertyDetail />} />
        <Route path="403" element={<Forbidden />} />
        <Route path="*" element={<NotFound />} />
      </Route>
      <Route path="investor" element={<ProtectedRoute role="INVESTOR" />}>
        <Route element={<InvestorLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="portfolio" element={<Portfolio />} />
          <Route path="invest/:id" element={<Checkout />} />
          <Route path="wallet" element={<Wallet />} />
          <Route path="kyc" element={<Kyc />} />
          <Route path="enquiries" element={<Enquiries />} />
          <Route path="notifications" element={<Notifications />} />
        </Route>
      </Route>
    </Routes>
  );
}
