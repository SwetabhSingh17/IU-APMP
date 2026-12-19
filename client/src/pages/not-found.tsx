import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { AlertCircle, Home } from "lucide-react";
import { Link } from "wouter";

export default function NotFound() {
  return (
    <div className="relative min-h-screen w-full flex items-center justify-center bg-md-surface p-4 overflow-hidden">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -right-24 h-80 w-80 rounded-full bg-md-secondary-container/70 dark:bg-md-primary/15 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
        <div className="absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-md-tertiary-container/60 dark:bg-md-tertiary/15 blur-3xl mix-blend-multiply dark:mix-blend-normal" />
      </div>
      <Card className="relative z-10 w-full max-w-md rounded-[32px] p-2 shadow-lg">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-md-error-container text-md-on-error-container">
              <AlertCircle className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-medium text-md-on-surface tracking-[-0.01em]">
                404 Page Not Found
              </h1>
              <p className="text-sm text-md-on-surface-variant mt-0.5">
                The page you&apos;re looking for doesn&apos;t exist.
              </p>
            </div>
          </div>
          <Link href="/">
            <Button className="w-full h-11 gap-2 mt-2">
              <Home className="h-4 w-4 shrink-0" />
              Back to Dashboard
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
