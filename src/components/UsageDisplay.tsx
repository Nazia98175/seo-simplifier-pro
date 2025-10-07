import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";

interface UsageDisplayProps {
  userId: string;
}

const UsageDisplay = ({ userId }: UsageDisplayProps) => {
  const { toast } = useToast();
  const [usageCount, setUsageCount] = useState(0);
  const [subscription, setSubscription] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchUsageData();
  }, [userId]);

  const fetchUsageData = async () => {
    try {
      const { data: usage } = await supabase
        .from("usage_tracking")
        .select("*")
        .eq("user_id", userId);

      const { data: sub } = await supabase
        .from("subscriptions")
        .select("*")
        .eq("user_id", userId)
        .single();

      setUsageCount(usage?.length || 0);
      setSubscription(sub);
    } catch (error) {
      console.error("Error fetching usage:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubscribe = () => {
    toast({
      title: "Coming Soon",
      description: "Payment integration will be available soon. For now, contact support.",
    });
  };

  const freeLimit = 3;
  const hasSubscription = subscription?.status === "active";
  const usagePercentage = hasSubscription ? 0 : (usageCount / freeLimit) * 100;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Your Usage</CardTitle>
        <CardDescription>
          {hasSubscription
            ? "You have unlimited access"
            : `${usageCount} of ${freeLimit} free analyses used`}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!hasSubscription && (
          <>
            <Progress value={usagePercentage} className="w-full" />
            {usageCount >= freeLimit && (
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">
                  You've reached your free limit. Subscribe for unlimited access.
                </p>
                <Button onClick={handleSubscribe} className="w-full">
                  Subscribe - $29/month
                </Button>
              </div>
            )}
          </>
        )}
        {hasSubscription && (
          <div className="text-sm text-muted-foreground">
            Subscription active until {new Date(subscription.current_period_end).toLocaleDateString()}
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default UsageDisplay;
