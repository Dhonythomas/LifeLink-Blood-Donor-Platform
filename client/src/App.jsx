import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireRole } from './components/RouteGuards.jsx';
import { PageLoader } from './components/ui/Feedback.jsx';
import Home from './pages/public/Home.jsx';

const Login = lazy(() => import('./pages/public/Login.jsx'));
const Register = lazy(() => import('./pages/public/Register.jsx'));
const NotFound = lazy(() => import('./pages/public/NotFound.jsx'));

const Notifications = lazy(() => import('./pages/shared/Notifications.jsx'));
const Support = lazy(() => import('./pages/shared/Support.jsx'));
const Settings = lazy(() => import('./pages/shared/Settings.jsx'));

const DonorOverview = lazy(() => import('./pages/donor/Overview.jsx'));
const DonorRequests = lazy(() => import('./pages/donor/Requests.jsx'));
const DonorDonations = lazy(() => import('./pages/donor/Donations.jsx'));
const DonorProfile = lazy(() => import('./pages/donor/Profile.jsx'));

const RecipientOverview = lazy(() => import('./pages/recipient/Overview.jsx'));
const FindDonors = lazy(() => import('./pages/recipient/FindDonors.jsx'));
const NewRequest = lazy(() => import('./pages/recipient/NewRequest.jsx'));
const MyRequests = lazy(() => import('./pages/recipient/MyRequests.jsx'));
const RequestDetail = lazy(() => import('./pages/recipient/RequestDetail.jsx'));

const AdminDashboard = lazy(() => import('./pages/admin/Dashboard.jsx'));
const AdminAnalytics = lazy(() => import('./pages/admin/Analytics.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/Users.jsx'));
const AdminVerification = lazy(() => import('./pages/admin/Verification.jsx'));
const AdminRequests = lazy(() => import('./pages/admin/Requests.jsx'));
const AdminComplaints = lazy(() => import('./pages/admin/Complaints.jsx'));
const AdminActivity = lazy(() => import('./pages/admin/Activity.jsx'));

export default function App() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        <Route path="/" element={<Home />} />

        <Route element={<GuestOnly />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
        </Route>

        <Route path="/donor" element={<RequireRole role="DONOR" />}>
          <Route index element={<DonorOverview />} />
          <Route path="requests" element={<DonorRequests />} />
          <Route path="donations" element={<DonorDonations />} />
          <Route path="profile" element={<DonorProfile />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="support" element={<Support />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route path="/recipient" element={<RequireRole role="RECIPIENT" />}>
          <Route index element={<RecipientOverview />} />
          <Route path="donors" element={<FindDonors />} />
          <Route path="requests" element={<MyRequests />} />
          <Route path="requests/new" element={<NewRequest />} />
          <Route path="requests/:id" element={<RequestDetail />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="support" element={<Support />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route path="/admin" element={<RequireRole role="ADMIN" />}>
          <Route index element={<AdminDashboard />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="verification" element={<AdminVerification />} />
          <Route path="requests" element={<AdminRequests />} />
          <Route path="complaints" element={<AdminComplaints />} />
          <Route path="activity" element={<AdminActivity />} />
          <Route path="notifications" element={<Notifications />} />
          <Route path="settings" element={<Settings />} />
        </Route>

        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
}
