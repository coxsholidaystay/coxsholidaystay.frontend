import AvailabilityDashboard from "../../components/AvailabilityDashboard";

export const metadata = {
  title: "Availability calendar",
  robots: { index: false, follow: false }
};

export default function AvailabilityPage() {
  return <AvailabilityDashboard />;
}
