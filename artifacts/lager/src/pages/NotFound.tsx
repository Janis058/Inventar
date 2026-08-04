import { Link } from "wouter";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container mx-auto px-4 py-24 flex flex-col items-center text-center">
      <div className="w-20 h-20 rounded-full bg-secondary/10 flex items-center justify-center mb-6">
        <AlertTriangle className="w-10 h-10 text-secondary" />
      </div>
      <h1 className="text-4xl font-bold mb-3">Sektor nicht gefunden</h1>
      <p className="text-muted-foreground max-w-md mb-8">
        Die gesuchte Seite oder Kiste konnte nicht im System gefunden werden. 
        Möglicherweise wurde sie verschoben oder existiert nicht.
      </p>
      
      <Button size="lg" className="gap-2" asChild>
        <Link href="/">
          Zurück zur Übersicht
        </Link>
      </Button>
    </div>
  );
}