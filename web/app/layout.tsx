import { GeistSans } from "geist/font/sans";
import "./globals.css";
export const metadata = {
  title: "VibeASO",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de" suppressHydrationWarning className={GeistSans.variable}>
      <body className="antialiased">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "if ((localStorage.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark') document.documentElement.classList.add('dark')",
          }}
        />
        {children}
      </body>
    </html>
  );
}
