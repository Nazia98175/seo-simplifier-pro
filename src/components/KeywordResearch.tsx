import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";

interface KeywordResearchProps {
  userId: string;
}

const KeywordResearch = ({ userId }: KeywordResearchProps) => {
  const { toast } = useToast();
  const [keyword, setKeyword] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  const handleResearch = async () => {
    if (!keyword) {
      toast({
        title: "Error",
        description: "Please enter a keyword",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    setResult(null);

    try {
      const { data, error } = await supabase.functions.invoke("analyze-keywords", {
        body: { keyword, userId },
      });

      if (error) throw error;

      if (data.needsSubscription) {
        toast({
          title: "Subscription Required",
          description: "You've used your 3 free analyses. Please subscribe to continue.",
          variant: "destructive",
        });
      } else {
        setResult(data);
        toast({
          title: "Research Complete",
          description: "Your keyword research is ready",
        });
      }
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to research keyword",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Keyword Research Tool</CardTitle>
        <CardDescription>
          Research keywords and get AI-powered insights on search volume and competition
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input
            placeholder="Enter keyword..."
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            disabled={loading}
          />
          <Button onClick={handleResearch} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Researching...
              </>
            ) : (
              "Research"
            )}
          </Button>
        </div>

        {result && (
          <div className="space-y-4 mt-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">AI Summary</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="whitespace-pre-wrap text-muted-foreground">{result.aiSummary}</p>
              </CardContent>
            </Card>

            {result.keywords && result.keywords.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Related Keywords</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {result.keywords.map((kw: any, idx: number) => (
                      <div key={idx} className="flex justify-between items-center p-3 bg-muted/50 rounded-lg">
                        <span className="font-medium">{kw.text}</span>
                        <div className="flex gap-4 text-sm text-muted-foreground">
                          <span>Volume: {kw.searchVolume || "N/A"}</span>
                          <span>Competition: {kw.competition || "N/A"}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default KeywordResearch;
