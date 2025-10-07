import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { url, userId } = await req.json();

    if (!url || !userId) {
      throw new Error("URL and userId are required");
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
    );

    // Check usage limit
    const { data: usage } = await supabase
      .from("usage_tracking")
      .select("*")
      .eq("user_id", userId);

    const { data: subscription } = await supabase
      .from("subscriptions")
      .select("*")
      .eq("user_id", userId)
      .eq("status", "active")
      .single();

    const hasActiveSubscription = subscription !== null;
    const usageCount = usage?.length || 0;

    if (!hasActiveSubscription && usageCount >= 3) {
      return new Response(
        JSON.stringify({
          needsSubscription: true,
          message: "Free limit reached. Please subscribe to continue.",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Call Google PageSpeed Insights API
    const pagespeedApiKey = "AIzaSyCKGHCDzkjrNFuJQqB5k9a9SdG3FH-XZEc"; // Free public API key for testing
    const pagespeedUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      url
    )}&key=${pagespeedApiKey}`;

    console.log("Calling PageSpeed API:", pagespeedUrl);
    
    const response = await fetch(pagespeedUrl);
    if (!response.ok) {
      throw new Error(`PageSpeed API error: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("PageSpeed API response received");

    // Extract key metrics
    const lighthouseResult = data.lighthouseResult;
    const score = Math.round((lighthouseResult?.categories?.performance?.score || 0) * 100);
    
    const metrics = {
      "First Contentful Paint": lighthouseResult?.audits?.["first-contentful-paint"]?.displayValue || "N/A",
      "Speed Index": lighthouseResult?.audits?.["speed-index"]?.displayValue || "N/A",
      "Largest Contentful Paint": lighthouseResult?.audits?.["largest-contentful-paint"]?.displayValue || "N/A",
      "Time to Interactive": lighthouseResult?.audits?.["interactive"]?.displayValue || "N/A",
      "Total Blocking Time": lighthouseResult?.audits?.["total-blocking-time"]?.displayValue || "N/A",
      "Cumulative Layout Shift": lighthouseResult?.audits?.["cumulative-layout-shift"]?.displayValue || "N/A",
    };

    // Get AI summary using Lovable AI
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY not configured");
    }

    const aiPrompt = `Analyze this PageSpeed Insights data and provide a clear, concise summary in simple language.

Performance Score: ${score}/100
Metrics: ${JSON.stringify(metrics, null, 2)}

Provide:
1. Overall assessment of the website's performance
2. Top 3 issues to address
3. Quick recommendations to improve the score

Keep it under 200 words and easy to understand for non-technical users.`;

    console.log("Calling Lovable AI for summary");

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          { role: "system", content: "You are an SEO expert who explains technical concepts in simple terms." },
          { role: "user", content: aiPrompt },
        ],
      }),
    });

    if (!aiResponse.ok) {
      throw new Error(`AI API error: ${aiResponse.statusText}`);
    }

    const aiData = await aiResponse.json();
    const aiSummary = aiData.choices?.[0]?.message?.content || "Analysis complete. Check the metrics above.";
    console.log("AI summary generated");

    // Track usage
    await supabase.from("usage_tracking").insert({
      user_id: userId,
      analysis_type: "pagespeed",
      url: url,
    });

    // Store result
    await supabase.from("analysis_results").insert({
      user_id: userId,
      analysis_type: "pagespeed",
      url: url,
      raw_data: data,
      ai_summary: aiSummary,
    });

    console.log("Usage tracked and result stored");

    return new Response(
      JSON.stringify({
        score,
        metrics,
        aiSummary,
        needsSubscription: false,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error: any) {
    console.error("Error:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
