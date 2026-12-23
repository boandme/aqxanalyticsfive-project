import type { Metadata } from "next";
import Check from "./Check";
export const metadata: Metadata = { title: "Readiness check · PeakReady" };
export default function Page() { return <Check />; }
