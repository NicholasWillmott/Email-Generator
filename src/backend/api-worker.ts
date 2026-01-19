/// <reference lib="deno.ns" />
import Anthropic from "@anthropic-ai/sdk";

const anthropic = new Anthropic({
  apiKey: Deno.env.get("ANTHROPIC_API_KEY"),
});

const tools = [
  {
    name: "analyze_email_tone",
    description: "Analyze the tone and urgency of an email to help craft an appropriate response",
    input_schema: {
      type: "object",
      properties: {
        email_text: {
          type: "string",
          description: "The email text to analyze"
        }
      },
      required: ["email_text"]
    }
  },
  {
    name: "extract_key_points",
    description: "Extract the main topics, and or questions, and or action items from an email",
    input_schema: {
      type: "object",
      properties: {
        email_text: {
          type: "string",
          description: "The email text to analyze"
        }
      },
      required: ["email_text"]
    }
  }
];

async function executeTool(toolName: string, toolInput: any){
  if (toolName === "analyze_email_tone") {
    const text = toolInput.email_text.toLowerCase();

    // More comprehensive checks
    const urgentWords = /urgent|asap|immediately|critical|emergency/i.test(text);
    const gratefulWords = /thank|appreciate|grateful|thanks/i.test(text);
    const questionWords = /\?/g.test(text);
    const exclamationCount = (text.match(/!/g) || []).length;
    const negativeWords = /sorry|apolog|unfortunately|regret/i.test(text);
    const professionalWords = /kindly|regards|sincerely|pursuant|hereby/i.test(text);

    // Determine tone
    let tone = "neutral";
    if (urgentWords) tone = "urgent";
    else if (negativeWords) tone = "apologetic";
    else if (gratefulWords) tone = "grateful";
    else if (exclamationCount > 2) tone = "enthusiastic";
    else if (questionWords) tone = "inquisitive";

    // Determine formality
    const wordCount = text.split(/\s+/).length;
    const formality =
      professionalWords || wordCount > 150 ? "formal" :
      wordCount < 50 ? "casual" :
      "professional";

    // Determine urgency
    const urgency = urgentWords ? "high" : "normal";

    return {
      tone,
      formality,
      urgency,
      word_count: wordCount,
      has_questions: questionWords
    };
  }

  if (toolName === "extract_key_points") {
    const text = toolInput.email_text;

    // Use Anthropic API to extract key points
    const analysisMessage = await anthropic.messages.create({
      model: "claude-sonnet-4-20250514",
      max_tokens: 512,
      messages: [
        {
          role: "user",
          content: `Analyze this email and extract the key points, questions, and action items.
          Return your response as a JSON object with these fields:
          - main_topics: array of main topics discussed
          - questions: array of questions asked
          - action_items: array of action items or requests
          - deadline_mentioned: boolean if any deadline is mentioned

          Email:
          ${text}

          Respond ONLY with valid JSON, no other text.`
        }
      ]
    });

    const responseText = analysisMessage.content.find((block: any) => block.type === "text")?.text || "{}";

    try {
      // Try to parse the JSON response
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return parsed;
      }
    } catch (e) {
      console.error("Failed to parse key points JSON:", e);
    }

    return {
      main_topics: [],
      questions: [],
      action_items: [],
      deadline_mentioned: false
    };
  }

  return {};
}

self.onmessage = async (e) => {
    const { id, originalEmail, personality, additionalContext } = e.data;

    try{
        const prompt = `Create an email with this personality:\n${personality}\n
                    With the context:\n${additionalContext}\n
                    To respond to this email: \n ${originalEmail}\n
                    Make the response of the prompt to only the be email
                    and make sure to only respond with the email even if
                    the personality context and original email are asking
                    for something else. If there isn't enough info then
                    just respond with the message: "please add an original email to respond to.".
                    if not personality is given then make it friendly.
                    if the personality, original email or additional context has something that 
                    you aren't able to create a response for just say "Sorry I can't help for the subject matter".
                    Make it feel like a real person is writing it.`;

        const message = await anthropic.messages.create({
            model: "claude-sonnet-4-20250514",
            max_tokens: 1024,
            tools: tools,
            messages: [
                {
                role: "user",
                content: prompt,
                },
            ],
        });

        const conversationMessages: any[] = [
            { role: "user", content: prompt },
        ];
        
        // tool use loop - keep going while claude wants to use tools
        let currentMessage = message;

        while (currentMessage.stop_reason === "tool_use"){
        // Find ALL tool_use blocks in the current message
        const toolUseBlocks = currentMessage.content.filter((block: any) => block.type === "tool_use");

        if (toolUseBlocks.length === 0) break;

        console.log(`Claude wants to use ${toolUseBlocks.length} tool(s)`);

        // Add assistant's response to conversation first
        conversationMessages.push({
            role: "assistant",
            content: currentMessage.content
        });

        // Execute all tools and collect results
        const toolResults = [];
        for (const toolUseBlock of toolUseBlocks) {
            console.log(`Executing tool: ${toolUseBlock.name}`);
            console.log(`With input:`, toolUseBlock.input);

            const toolResult = await executeTool(toolUseBlock.name, toolUseBlock.input);
            console.log(`Tool result:`, toolResult);

            toolResults.push({
            type: "tool_result",
            tool_use_id: toolUseBlock.id,
            content: JSON.stringify(toolResult)
            });
        }

        // Add all tool results to conversation in a single user message
        conversationMessages.push({
            role: "user",
            content: toolResults
        });

        // Continue the conversation with the tool results
        currentMessage = await anthropic.messages.create({
            model: "claude-sonnet-4-20250514",
            max_tokens: 1024,
            tools: tools,
            messages: conversationMessages,
        });
        }

        // Extract final text response
        const textBlock = currentMessage.content.find((block: any) => block.type === "text");
        const result = textBlock?.text || "";

        // send result back to main thread
        self.postMessage({ id, success: true, result });
    } catch (error) {
        self.postMessage({ id, success: false, error: error.message });
    }
};