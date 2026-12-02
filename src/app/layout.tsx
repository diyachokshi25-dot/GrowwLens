import type { Metadata } from "next";
import { WorkspaceProvider } from "./workspace-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "GrowwLens — Review Intelligence",
  description: "Turn recent Groww customer feedback into product signals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <WorkspaceProvider>{children}</WorkspaceProvider>
      </body>
    </html>
  );
}
