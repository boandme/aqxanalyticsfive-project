import type { Metadata } from "next";
import Explorer from "./Explorer";
export const metadata: Metadata = { title: "Match explorer · PeakReady" };
export default function Page() { return <Explorer />; }
