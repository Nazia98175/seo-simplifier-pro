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
    const { keyword, userId } = await req.json();

    if (!keyword || !userId) {
      throw new Error("Keyword and userId are required");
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

    console.log("Analyzing keyword:", keyword);

    // Use AI to generate keyword research insights
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY not configured");
    }

    const aiPrompt = `Provide keyword research analysis for: "${keyword}"

Provide:
1. Estimated search volume range (High/Medium/Low)
2. Competition level (High/Medium/Low)
3. 5-7 related keywords with similar search intent
4. Top 3 recommendations for targeting this keyword

Format the related keywords as a simple list with estimated metrics.
Keep the analysis under 200 words and practical for SEO optimization.`;

    console.log("Calling Lovable AI for keyword analysis");

    const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [
          {
            role: "system",
            content: "You are an SEO keyword research expert. Provide practical insights.",
          },
          { role: "user", content: aiPrompt },
        ],
      }),
    });

    if (!aiResponse.ok) {
      throw new Error(`AI API error: ${aiResponse.statusText}`);
    }

    const aiData = await aiResponse.json();
    const aiSummary = aiData.choices?.[0]?.message?.content || "Keyword analysis complete.";
    console.log("AI analysis generated");

    // Generate related keywords with mock data
    const relatedKeywords = [
      { text: `${keyword} guide`, searchVolume: "Medium", competition: "Low" },
      { text: `best ${keyword}`, searchVolume: "High", competition: "High" },
      { text: `${keyword} tips`, searchVolume: "Medium", competition: "Medium" },
      { text: `how to ${keyword}`, searchVolume: "High", competition: "Medium" },
      { text: `${keyword} 2025`, searchVolume: "Low", competition: "Low" },
    ];

    // Track usage
    await supabase.from("usage_tracking").insert({
      user_id: userId,
      analysis_type: "keyword",
      url: keyword,
    });

    // Store result
    await supabase.from("analysis_results").insert({
      user_id: userId,
      analysis_type: "keyword",
      url: keyword,
      raw_data: { keyword, relatedKeywords },
      ai_summary: aiSummary,
    });

    console.log("Usage tracked and result stored");

    return new Response(
      JSON.stringify({
        keyword,
        keywords: relatedKeywords,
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
