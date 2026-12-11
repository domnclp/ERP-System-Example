import { redirect } from "next/navigation";

// The proxy sends signed-out people to /login before this runs; everyone else
// opens on the Dashboard.
export default function Home() {
  redirect("/dashboard");
}
