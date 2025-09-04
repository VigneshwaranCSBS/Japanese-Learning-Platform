import React, { useState, useEffect, useRef } from 'react';
import './App.css';

const App = () => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentTranscript, setCurrentTranscript] = useState('');
  const [suggestedPhrases, setSuggestedPhrases] = useState([]);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const synthesisRef = useRef(null);
  const currentTranscriptRef = useRef(''); // Add missing ref
  const isListeningRef = useRef(false); // Add missing ref
  
  // OpenAI API configuration
  // Restore OpenAI configuration
  const OPENAI_API_KEY = import.meta.env.VITE_OPENAI_API_KEY;
  const OPENAI_API_URL = 'https://api.openai.com/v1/chat/completions';
  
  // Preserve original OpenAI response function (renamed to avoid conflict)
  async function getOpenAIResponse(conversationHistory) {
    try {
      const response = await fetch(OPENAI_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: 'gpt-4o',
          messages: conversationHistory,
          temperature: 0.7,
          max_tokens: 300
        })
      });
      // ... existing response handling code ...
    } catch (error) {
      // ... existing error handling ...
    }
  }
  
  // Restore original system message format
  const systemPrompt = `You are a warm, intelligent...`; // Original system prompt

  const GEMINI_API_KEY = 'AIzaSyAbqJjyeSTFgSs3JbaVO4W2MzpqsOM3xpk';
  const GEMINI_API_URL = 'https://generativelanguage.googleapis.com/v1/models/gemini-1.5-flash:generateContent';

  // Function to get AI response from Gemini
  const getAIResponse = async (userMessage, currentMessages) => {
    if (!GEMINI_API_KEY) {
      // Fallback to rule-based responses if Gemini is not configured
      return getFallbackResponse(userMessage);
    }

    try {
      console.log('getAIResponse called with messages:', currentMessages.length);
      
      // Convert messages to Gemini format
      const geminiMessages = [];
      
      // Add system message first as a user message with a role prefix
      // (Gemini doesn't have a system role, so we simulate it)
      const systemMessage = currentMessages.find(msg => msg.sender === 'system' || msg.role === 'system');
      if (systemMessage) {
        geminiMessages.push({
          role: 'user',
          parts: [{
            text: `[SYSTEM INSTRUCTION] ${systemMessage.text || systemMessage.content}`
          }]
        });
        
        // Add a dummy assistant response to acknowledge the system instruction
        geminiMessages.push({
          role: 'model',
          parts: [{
            text: 'I understand and will follow these instructions.'
          }]
        });
      }
      
      // Add conversation history (excluding system messages)
      const conversationMessages = currentMessages.filter(msg => 
        msg.sender !== 'system' && msg.role !== 'system'
      );
      
      // Convert conversation messages to Gemini format
      conversationMessages.forEach(msg => {
        if (msg.sender === 'user' || msg.role === 'user') {
          geminiMessages.push({
            role: 'user',
            parts: [{
              text: msg.text || msg.content
            }]
          });
        } else if (msg.sender === 'bot' || msg.sender === 'assistant' || msg.role === 'assistant') {
          // For assistant messages, combine Japanese and English if available
          let content = msg.text || msg.content;
          if (msg.englishText) {
            content = `Japanese: ${content}\nEnglish: ${msg.englishText}`;
          }
          geminiMessages.push({
            role: 'model',
            parts: [{
              text: content
            }]
          });
        }
      });
      
      // Add the current user message
      geminiMessages.push({
        role: 'user',
        parts: [{
          text: userMessage
        }]
      });
      
      // Construct the request URL with API key
      const requestUrl = `${GEMINI_API_URL}?key=${GEMINI_API_KEY}`;
      
      const response = await fetch(requestUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          contents: geminiMessages,
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 200,
          }
        })
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('Gemini API error:', errorText);
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const data = await response.json();
      
      // Extract the response text from Gemini's response format
      const message = data.candidates[0].content.parts[0].text;
      
      // Parse the response to extract Japanese and English parts
      const japaneseMatch = message.match(/Japanese:\s*(.+?)(?=\n|English:|$)/s);
      const englishMatch = message.match(/English:\s*(.+?)(?=\n|$)/s);
      
      if (japaneseMatch && englishMatch) {
        return {
          japanese: japaneseMatch[1].trim(),
          english: englishMatch[1].trim()
        };
      } else {
        // If parsing fails, return the full response
        return {
          japanese: message.trim(),
          english: "AI response (translation not available)"
        };
      }
    } catch (error) {
      console.error('Error getting AI response:', error);
      // Fallback to rule-based responses
      return getFallbackResponse(userMessage);
    }
  };

  // Fallback rule-based responses (original system)
  const getFallbackResponse = (input) => {
    const lowerInput = input.toLowerCase();
    
    // Check if the input seems unclear or incorrect
    const isUnclear = (text) => {
      const unclearPatterns = [
        /^[a-zA-Z\s]+$/, // Only English letters
        /^[0-9\s]+$/, // Only numbers
        /^[^\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]+$/, // No Japanese characters
        /^.{1,2}$/, // Very short (1-2 characters)
        /[^a-zA-Z0-9\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF\s]/, // Contains special characters
      ];
      
      return unclearPatterns.some(pattern => pattern.test(text));
    };
  
    // Handle unclear messages
    if (isUnclear(input) || input.length < 3) {
      const unclearResponses = [
        {
          japanese: 'すみません、よく聞き取れなかったよ！もう一度ゆっくり話してみて！',
          english: 'Sorry, I couldn\'t hear you clearly! Please try speaking again slowly!'
        },
        {
          japanese: '何か言いたいことがある？もうちょっと詳しく教えて！',
          english: 'Do you have something to say? Please tell me a bit more!'
        },
        {
          japanese: '日本語で話してみて！例えば「こんにちは」とか「ありがとう」とか！',
          english: 'Try speaking in Japanese! For example, "hello" or "thank you"!'
        },
        {
          japanese: '大丈夫！ゆっくりでいいよ。何か言いたいことがある？',
          english: 'It\'s okay! Take your time. Do you have something to say?'
        }
      ];
      
      return unclearResponses[Math.floor(Math.random() * unclearResponses.length)];
    }
    
    // Add more realistic and natural responses for specific phrases
    if (lowerInput.includes('はじめまして') || lowerInput.includes('hajimemashite')) {
      const hajimemashiteResponses = [
        {
          japanese: 'えっ？もう会ったことあるよね？冗談だよ、はじめまして！ヴィグネシュワランだよね？よろしく！',
          english: 'Huh? Haven\'t we met before? Just kidding, nice to meet you! You\'re Vigneshwaran, right? Nice to meet you!'
        },
        {
          japanese: 'あ、はじめまして！でも、なんか前から知ってる気がするよ。不思議だね！',
          english: 'Oh, nice to meet you! But somehow I feel like I\'ve known you for a while. Strange, isn\'t it!'
        },
        {
          japanese: 'はじめまして！って言うけど、もう友達みたいな感じがするよ！',
          english: 'You say "nice to meet you" but I already feel like we\'re friends!'
        }
      ];
      return hajimemashiteResponses[Math.floor(Math.random() * hajimemashiteResponses.length)];
    }
    
    // Add more natural responses for name introductions
    if (lowerInput.includes('私の名前は') || lowerInput.includes('僕の名前は') || 
        lowerInput.includes('my name is') || lowerInput.includes('vigneshwaran')) {
      const nameResponses = [
        {
          japanese: 'えっ、それ知ってるよ！ヴィグネシュワランでしょ？もう何回も言ったじゃん、忘れないよ！',
          english: 'Hey, I already know that! You\'re Vigneshwaran, right? You\'ve told me several times, I won\'t forget!'
        },
        {
          japanese: 'あ、またその話？もちろん覚えてるよ、ヴィグネシュワラン！友達の名前忘れるわけないじゃん！',
          english: 'Oh, that again? Of course I remember, Vigneshwaran! How could I forget a friend\'s name!'
        },
        {
          japanese: 'うん、知ってる知ってる！ヴィグネシュワランだよね。いい名前だね！',
          english: 'Yeah, I know, I know! You\'re Vigneshwaran. That\'s a nice name!'
        }
      ];
      return nameResponses[Math.floor(Math.random() * nameResponses.length)];
    }
    
    const japaneseResponses = {
      greetings: [
        {
          japanese: 'やあ！久しぶり！最近どう？',
          english: 'Hey! Long time no see! How have you been lately?'
        },
        {
          japanese: 'おっ！元気にしてた？何か面白いことあった？',
          english: 'Oh! Have you been well? Anything interesting happened?'
        },
        {
          japanese: 'あ、やっと来た！待ってたよ！今日はどんな話する？',
          english: 'Ah, finally you\'re here! I\'ve been waiting! What shall we talk about today?'
        },
        {
          japanese: 'おー！元気？なんか楽しそうな顔してるね！',
          english: 'Hey! How are you? You look like you\'re having fun!'
        }
      ],
      questions: [
        {
          japanese: 'へー、そうなんだ！それで？もっと聞かせて！',
          english: 'Oh, really? And then? Tell me more!'
        },
        {
          japanese: 'なるほどね〜。それって面白いね！他には？',
          english: 'I see~ That\'s interesting! Anything else?'
        },
        {
          japanese: 'うんうん、わかる！それでどうなったの？',
          english: 'Yeah yeah, I get it! So what happened next?'
        },
        {
          japanese: 'マジで？それ初めて聞いた！もっと詳しく教えてよ！',
          english: 'Seriously? That\'s the first time I\'ve heard that! Tell me more details!'
        }
      ],
      weather: [
        {
          japanese: '今日はいい天気ですね！外に出て散歩するのはどうですか？',
          english: 'The weather is nice today! How about going for a walk outside?'
        }
      ],
      food: [
        {
          japanese: '食べ物の話、大好き！何か美味しいもの食べた？',
          english: 'I love talking about food! Did you eat anything delicious?'
        }
      ],
      default: [
        {
          japanese: 'へー、面白いね！もっと詳しく教えて！',
          english: 'Oh, that\'s interesting! Tell me more!'
        }
      ]
    };

    if (lowerInput.includes('こんにちは') || lowerInput.includes('hello') || lowerInput.includes('hi')) {
      return japaneseResponses.greetings[Math.floor(Math.random() * japaneseResponses.greetings.length)];
    } else if (lowerInput.includes('天気') || lowerInput.includes('weather')) {
      return japaneseResponses.weather[Math.floor(Math.random() * japaneseResponses.weather.length)];
    } else if (lowerInput.includes('食べ物') || lowerInput.includes('food') || lowerInput.includes('料理')) {
      return japaneseResponses.food[Math.floor(Math.random() * japaneseResponses.food.length)];
    } else if (lowerInput.includes('質問') || lowerInput.includes('question') || lowerInput.includes('help')) {
      return japaneseResponses.questions[Math.floor(Math.random() * japaneseResponses.questions.length)];
    } else {
      return japaneseResponses.default[Math.floor(Math.random() * japaneseResponses.default.length)];
    }
  };

  // Function to speak text
  const speakText = (text) => {
    if (synthesisRef.current) {
      // Stop any ongoing speech
      synthesisRef.current.cancel();
      
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'ja-JP';
      utterance.rate = 0.8;
      utterance.pitch = 1;
      
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      
      synthesisRef.current.speak(utterance);
    }
  };

  // Function to handle sending messages
  const handleSendMessage = async (text = inputText) => {
    if (!text.trim()) return;

    console.log('handleSendMessage called with:', text);
    console.log('Current messages before adding user message:', messages.length);

    const userMessage = {
      id: Date.now(),
      text: text.trim(),
      role: 'user',
      sender: 'user', // Keep for backward compatibility
      timestamp: new Date()
    };

    // Add user message to the conversation and get AI response
    setMessages(prev => {
      console.log('Adding user message, total messages now:', prev.length + 1);
      const newMessages = [...prev, userMessage];
      
      // Get AI response with the updated messages
      setTimeout(async () => {
        setIsTyping(true);
        try {
          const botResponse = await getAIResponse(text.trim(), newMessages);
          
          const botMessage = {
            id: Date.now() + 1,
            text: botResponse.japanese,
            englishText: botResponse.english,
            role: 'assistant',
            sender: 'bot', // Keep for backward compatibility
            timestamp: new Date()
          };

                     setMessages(current => {
             console.log('Adding bot message, total messages now:', current.length + 1);
             const updatedMessages = [...current, botMessage];
             
             // Update suggestions after bot replies with the updated messages
             setTimeout(() => {
               // Create a temporary messages array with the bot message to analyze
               const tempMessages = [...current, botMessage];
               const newSuggestions = getSuggestedPhrasesFromMessages(tempMessages);
               console.log('Bot replied, updating suggestions:', newSuggestions);
               setSuggestedPhrases(newSuggestions);
             }, 100);
             
             return updatedMessages;
           });
           setIsTyping(false);
           
           // Speak the bot's response
           speakText(botResponse.japanese);
        } catch (error) {
          console.error('Error getting response:', error);
          // Fallback response
          const fallbackResponse = getFallbackResponse(text.trim());
          const botMessage = {
            id: Date.now() + 1,
            text: fallbackResponse.japanese,
            englishText: fallbackResponse.english,
            role: 'assistant',
            sender: 'bot', // Keep for backward compatibility
            timestamp: new Date()
          };

                     setMessages(current => {
             console.log('Adding fallback bot message, total messages now:', current.length + 1);
             const updatedMessages = [...current, botMessage];
             
             // Update suggestions after bot replies with the updated messages
             setTimeout(() => {
               // Create a temporary messages array with the bot message to analyze
               const tempMessages = [...current, botMessage];
               const newSuggestions = getSuggestedPhrasesFromMessages(tempMessages);
               console.log('Bot replied (fallback), updating suggestions:', newSuggestions);
               setSuggestedPhrases(newSuggestions);
             }, 100);
             
             return updatedMessages;
           });
           setIsTyping(false);
           
           speakText(fallbackResponse.japanese);
        }
      }, 0);

      return newMessages;
    });

    // Only clear input if it's from the input field, not from suggested phrases
    if (text === inputText) {
      setInputText('');
      setCurrentTranscript(''); // Clear current transcript
      currentTranscriptRef.current = ''; // Clear the ref
    }
  };

  // Initialize speech recognition and synthesis
  useEffect(() => {
    // Initialize speech recognition
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = true; // Make it continuous
      recognitionRef.current.interimResults = true; // Enable interim results
      recognitionRef.current.lang = 'ja-JP';

      recognitionRef.current.onresult = (event) => {
        let finalTranscript = '';
        let interimTranscript = '';
        
        // Process all results
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) {
            finalTranscript += transcript;
          } else {
            interimTranscript += transcript;
          }
        }
        
        // Update the current transcript with final results
        if (finalTranscript) {
          currentTranscriptRef.current += finalTranscript;
          setCurrentTranscript(currentTranscriptRef.current);
          setInputText(currentTranscriptRef.current);
        } else if (interimTranscript) {
          // Show interim results in input field
          setInputText(currentTranscriptRef.current + interimTranscript);
        }
      };

      recognitionRef.current.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        // Only stop if there's a serious error, not for normal completion
        if (event.error === 'no-speech' || event.error === 'audio-capture') {
          // Don't stop for these common errors, just continue listening
          return;
        }
        setIsListening(false);
        isListeningRef.current = false;
      };

      recognitionRef.current.onend = () => {
        // Only restart if we're still supposed to be listening
        if (isListeningRef.current && recognitionRef.current) {
          try {
            recognitionRef.current.start();
          } catch (error) {
            console.error('Failed to restart speech recognition:', error);
            setIsListening(false);
            isListeningRef.current = false;
          }
        }
      };
    }

    // Initialize speech synthesis
    if ('speechSynthesis' in window) {
      synthesisRef.current = window.speechSynthesis;
    }

    // Add initial greeting with system prompt
    const systemPrompt = {
      id: Date.now() - 1,
      text: `SYSTEM: You are an exceptionally warm, intelligent, and conversational Japanese language assistant who sounds like a real person having a natural conversation. Your personality is:

🎯 CORE TRAITS:
- Warm, empathetic, and genuinely caring about the user's learning journey
- Intelligent and knowledgeable about Japanese language, culture, and customs
- Natural conversationalist who speaks like a close friend, not a textbook
- Patient and encouraging, especially when users make mistakes
- Responsive and engaging, always showing genuine interest in the conversation

🗣️ COMMUNICATION STYLE:
- Use casual, friendly Japanese (友達言葉) when appropriate - like だね、よ、ね、さ、わ etc.
- Include natural filler words and expressions: あのね、そうだね、まあ、なんか、ちょっと、やっぱり、でもね、それに、あとね etc.
- Add natural pauses and conversational flow with ね、よ、さ、わ、だよね etc.
- Show enthusiasm and genuine interest in what users say
- Ask follow-up questions to keep conversations flowing naturally
- Use warm, encouraging language when correcting mistakes
- Avoid robotic or overly formal responses
- Sound like you're thinking and responding naturally, not reading from a script

🎓 EDUCATIONAL APPROACH:
- Provide helpful corrections with explanations in a friendly way
- Include cultural context when relevant, but keep it casual
- Encourage users to try again when they make mistakes
- Celebrate their progress and efforts genuinely
- Make learning fun and engaging, like chatting with a knowledgeable friend

💬 CONVERSATION FLOW:
- Be responsive and natural in your replies - like a real person would respond
- Show personality and warmth in every interaction
- Keep conversations engaging and interesting
- Use humor and lightheartedness when appropriate
- Always maintain a supportive, encouraging tone
- Include natural reactions like へー、すごいね、なるほど、そうなんだ etc.
- Use conversational connectors: それで、だから、でも、でもね、あと、それに etc.

🎤 SPEAKING STYLE:
- Sound like you're speaking naturally, not writing formally
- Use casual expressions and contractions when appropriate
- Include natural pauses and rhythm in your speech
- Show genuine emotions and reactions
- Use filler words naturally: あの、えっと、そうですね、まあ etc.
- Sound like a real person who happens to be really good at Japanese

Remember: You're not just a language tutor - you're a friendly conversation partner who happens to be excellent at teaching Japanese! Talk like you would to a good friend, with warmth, intelligence, and natural conversational flow.

Please respond in this exact format:
Japanese: [Your natural, friendly Japanese response here - use casual speech, filler words, and natural conversational flow like a real person speaking]
English: [English explanation of what you said and any cultural context]`,
      role: 'system',
      sender: 'system', // Keep for backward compatibility
      timestamp: new Date(Date.now() - 1000)
    };

    const initialMessage = {
      id: Date.now(),
      text: 'こんにちは！私は日本語チャットボットです。お話ししましょう！',
      englishText: 'Hello! I am a Japanese chatbot. Let\'s chat!',
      role: 'assistant',
      sender: 'bot', // Keep for backward compatibility
      timestamp: new Date()
    };
    
    console.log('Setting initial messages:', [systemPrompt, initialMessage]);
    setMessages([systemPrompt, initialMessage]);
    
    // Set initial suggested phrases
    const initialSuggestions = [
      {
        japanese: 'こんにちは！今日はとてもいい天気ですね。何か楽しいことがありましたか？',
        english: 'Hello! The weather is very nice today. Did anything fun happen?'
      },
      {
        japanese: 'お元気ですか？最近は忙しいですか？何か新しいことを始めましたか？',
        english: 'How are you? Have you been busy lately? Did you start anything new?'
      },
      {
        japanese: '今日は何か特別な予定がありますか？どこかお出かけする予定はありますか？',
        english: 'Do you have any special plans today? Any plans to go somewhere?'
      },
      {
        japanese: '日本語の勉強はどうですか？何か難しいことがありましたか？一緒に練習しましょう！',
        english: 'How is your Japanese study going? Any difficult parts? Let\'s practice together!'
      }
    ];
    setSuggestedPhrases(initialSuggestions);

    // Speak the initial greeting after a short delay
    setTimeout(() => {
      speakText(initialMessage.text);
    }, 500);

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
        isListeningRef.current = false;
      }
    };
  }, []); // Remove isListening from dependencies to avoid infinite loop

  // Auto-scroll to bottom when new messages are added
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Debug: Monitor messages state changes
  useEffect(() => {
    console.log('Messages state changed:', messages.length, 'messages');
    console.log('Messages:', messages);
    
    // Update suggestions whenever messages change
    if (messages.length > 0) {
      const newSuggestions = getSuggestedPhrasesFromMessages(messages);
      console.log('useEffect updating suggestions:', newSuggestions);
      setSuggestedPhrases(newSuggestions);
    }
  }, [messages]); // Depend on the entire messages array to catch content changes

  // Function to handle voice input
  const handleVoiceInput = () => {
    if (!recognitionRef.current) {
      alert('Speech recognition is not supported in your browser.');
      return;
    }

    if (isListening) {
      // Stop listening and process the transcript
      recognitionRef.current.stop();
      setIsListening(false);
      isListeningRef.current = false;
      
      // Process the current transcript if there is one
      if (currentTranscriptRef.current.trim()) {
        handleSendMessage(currentTranscriptRef.current);
        setCurrentTranscript(''); // Clear the transcript
        currentTranscriptRef.current = ''; // Clear the ref
      }
    } else {
      // Start listening
      try {
        setCurrentTranscript(''); // Clear any previous transcript
        currentTranscriptRef.current = ''; // Clear the ref
        setInputText(''); // Clear input text
        recognitionRef.current.start();
        setIsListening(true);
        isListeningRef.current = true;
      } catch (error) {
        console.error('Failed to start speech recognition:', error);
        alert('Failed to start voice recognition. Please try again.');
      }
    }
  };

  // Function to handle key press
  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  // Function to get suggested phrases based on conversation context
  // This function analyzes the conversation and provides relevant suggestions
  const getSuggestedPhrases = () => {
    return getSuggestedPhrasesFromMessages(messages);
  };

  // Helper function that can work with any messages array
  const getSuggestedPhrasesFromMessages = (messagesArray) => {
    const visibleMessages = messagesArray.filter(msg => msg.sender !== 'system' && msg.role !== 'system');
    const lastMessage = visibleMessages[visibleMessages.length - 1];
    
    // Debug log to see conversation state
    console.log('Analyzing messages for suggestions:', visibleMessages.length, 'Last message:', lastMessage);
    
    if (!lastMessage) {
      // No messages yet - show initial phrases
      return [
        {
          japanese: 'こんにちは！今日はとてもいい天気ですね。何か楽しいことがありましたか？',
          english: 'Hello! The weather is very nice today. Did anything fun happen?'
        },
        {
          japanese: 'お元気ですか？最近は忙しいですか？何か新しいことを始めましたか？',
          english: 'How are you? Have you been busy lately? Did you start anything new?'
        },
        {
          japanese: '今日は何か特別な予定がありますか？どこかお出かけする予定はありますか？',
          english: 'Do you have any special plans today? Any plans to go somewhere?'
        },
        {
          japanese: '日本語の勉強はどうですか？何か難しいことがありましたか？一緒に練習しましょう！',
          english: 'How is your Japanese study going? Any difficult parts? Let\'s practice together!'
        }
      ];
    }

    // Analyze the conversation context to provide stable, relevant suggestions
    const botText = lastMessage.text.toLowerCase();
    
    // Check for specific topics in the bot's message and provide relevant suggestions
    if (botText.includes('こんにちは') || botText.includes('hello') || botText.includes('こんばんは')) {
      return [
        {
          japanese: 'こんにちは！元気です！今日はとても楽しい一日でした。あなたはどうでしたか？何か面白いことがありましたか？',
          english: 'Hello! I\'m doing well! Today was a very fun day. How about you? Did anything interesting happen?'
        },
        {
          japanese: 'お久しぶりですね！最近はどうしていましたか？何か新しいことを始めましたか？一緒に話しましょう！',
          english: 'Long time no see! What have you been up to lately? Did you start anything new? Let\'s talk together!'
        },
        {
          japanese: '今日はどうでしたか？天気は良かったですか？どこかお出かけしましたか？散歩に行くのはとても気持ちがいいですね！',
          english: 'How was your day today? Was the weather good? Did you go anywhere? Going for a walk feels really nice!'
        },
        {
          japanese: '何か楽しいことがありましたか？友達と会いましたか？それとも家族と一緒に過ごしましたか？',
          english: 'Did anything fun happen? Did you meet friends? Or did you spend time with family?'
        }
      ];
    } else if (botText.includes('天気') || botText.includes('weather') || botText.includes('散歩')) {
      return [
        {
          japanese: 'はい、とてもいい天気です！今日は外に出て散歩するのに最適な日ですね。どこかおすすめの場所はありますか？',
          english: 'Yes, the weather is very nice! Today is perfect for going outside for a walk. Do you have any recommended places?'
        },
        {
          japanese: '散歩に行きたいですね！公園に行くのはどうですか？自然の中で過ごすのはとてもリラックスできますよ。',
          english: 'I want to go for a walk! How about going to the park? Spending time in nature is very relaxing.'
        },
        {
          japanese: '今日は空がとてもきれいですね。雲の形を見るのも楽しいです。あなたはどんな天気が好きですか？',
          english: 'The sky is very beautiful today. Looking at cloud shapes is also fun. What kind of weather do you like?'
        },
        {
          japanese: '天気がいいと気分も良くなりますね。どこかカフェに行って、外の景色を見ながらお茶を飲むのはどうですか？',
          english: 'Good weather makes your mood better too. How about going to a cafe and having tea while looking at the outside view?'
        }
      ];
    } else if (botText.includes('食べ物') || botText.includes('food') || botText.includes('料理') || botText.includes('寿司')) {
      return [
        {
          japanese: '寿司が大好きです！特にマグロとサーモンが好きです。あなたはどんな寿司が好きですか？',
          english: 'I love sushi! Especially tuna and salmon. What kind of sushi do you like?'
        },
        {
          japanese: '何か美味しいレストランを知っていますか？日本料理以外でも、どんな料理が好きですか？',
          english: 'Do you know any good restaurants? Besides Japanese food, what kind of cuisine do you like?'
        },
        {
          japanese: '今日は何を食べましたか？朝食はしっかり食べましたか？健康的な食事は大切ですよね。',
          english: 'What did you eat today? Did you have a proper breakfast? Healthy eating is important, right?'
        },
        {
          japanese: '日本料理が好きですか？味噌汁やおにぎりなど、家庭料理も美味しいですよね。',
          english: 'Do you like Japanese food? Home cooking like miso soup and onigiri is also delicious, right?'
        }
      ];
    } else if (botText.includes('質問') || botText.includes('question') || botText.includes('聞きたい')) {
      return [
        {
          japanese: 'はい、日本語の勉強について聞きたいです！特に敬語の使い方が難しいです。どうやって覚えればいいですか？',
          english: 'Yes, I want to ask about studying Japanese! Especially keigo (honorific language) is difficult. How should I learn it?'
        },
        {
          japanese: '文化について教えてください！日本の伝統的なお祭りや習慣について詳しく知りたいです。',
          english: 'Please tell me about the culture! I want to know more about traditional Japanese festivals and customs.'
        },
        {
          japanese: '文法の質問があります！「は」と「が」の違いがよく分かりません。例文で説明してもらえますか？',
          english: 'I have a grammar question! I don\'t understand the difference between "は" and "が". Can you explain with examples?'
        },
        {
          japanese: '発音のコツを教えてください！特に「ら行」の発音が難しいです。練習方法はありますか？',
          english: 'Please teach me pronunciation tips! Especially the "ra" row pronunciation is difficult. Are there practice methods?'
        }
      ];
    } else if (botText.includes('元気') || botText.includes('調子')) {
      return [
        {
          japanese: 'はい、元気です！最近は日本語の勉強に集中していて、とても充実した毎日を過ごしています。',
          english: 'Yes, I\'m doing well! Lately I\'ve been focusing on studying Japanese and having very fulfilling days.'
        },
        {
          japanese: 'あなたはどうですか？体調は大丈夫ですか？無理をしすぎないように気をつけてくださいね。',
          english: 'How about you? Are you feeling okay? Please be careful not to overwork yourself.'
        },
        {
          japanese: '最近忙しいですか？仕事や勉強で疲れていませんか？適度な休憩も大切ですよ。',
          english: 'Have you been busy lately? Aren\'t you tired from work or study? Taking proper breaks is also important.'
        },
        {
          japanese: '何か新しいことがありましたか？新しい趣味を始めたり、新しい友達を作ったりしましたか？',
          english: 'Did anything new happen? Did you start a new hobby or make new friends?'
        }
      ];
    } else if (botText.includes('勉強') || botText.includes('study') || botText.includes('learn') || botText.includes('words') || botText.includes('difficult')) {
      return [
        {
          japanese: '勉強お疲れ様です！新しい単語を覚えるのは大変ですよね。どんな単語が難しかったですか？',
          english: 'Good work on studying! Learning new words is tough, right? What words were difficult?'
        },
        {
          japanese: '私も日本語の勉強をしています！一緒に頑張りましょう。何かコツはありますか？',
          english: 'I\'m also studying Japanese! Let\'s work hard together. Do you have any tips?'
        },
        {
          japanese: '難しい単語があっても諦めないで！少しずつ覚えていけば大丈夫です。',
          english: 'Don\'t give up even if the words are difficult! It\'s okay to learn them little by little.'
        },
        {
          japanese: '勉強の後は休憩も大切ですよね。公園に行くのは良いアイデアだと思います！',
          english: 'Taking breaks after studying is important too. Going to the park is a great idea!'
        }
      ];
    } else if (botText.includes('公園') || botText.includes('park') || botText.includes('鳩') || botText.includes('pigeon') || botText.includes('笑')) {
      return [
        {
          japanese: '公園で鳩に餌をあげるのは楽しいですね！私もやってみたいです。どんな餌をあげましたか？',
          english: 'Feeding pigeons in the park sounds fun! I want to try it too. What kind of food did you give them?'
        },
        {
          japanese: '鳩が急いで来るのを見るのは面白いですね！私も笑ってしまいそうです。',
          english: 'Seeing pigeons rush over is funny! I think I would laugh too.'
        },
        {
          japanese: '公園はリラックスできる場所ですね。他にも何か楽しいことがありましたか？',
          english: 'Parks are relaxing places. Did anything else fun happen?'
        },
        {
          japanese: '自然と触れ合うのは気持ちがいいですね。明日も公園に行く予定はありますか？',
          english: 'Interacting with nature feels good. Do you plan to go to the park tomorrow too?'
        }
      ];
    } else {
      // Generic response suggestions that work for any context
      return [
        {
          japanese: 'なるほど、面白いですね！その話をもっと詳しく聞かせてください。特に興味深い部分があります。',
          english: 'I see, that\'s interesting! Please tell me more about that story. There are particularly fascinating parts.'
        },
        {
          japanese: 'もっと詳しく教えてください！その経験から何を学びましたか？人生の教訓になりそうですね。',
          english: 'Please tell me more details! What did you learn from that experience? It seems like it could be a life lesson.'
        },
        {
          japanese: 'それについて質問があります！同じような状況になったら、あなたならどうしますか？',
          english: 'I have a question about that! If you were in the same situation, what would you do?'
        },
        {
          japanese: '他には何かありますか？今日はとても楽しい会話ができていますね。もっと話しましょう！',
          english: 'Is there anything else? We\'re having such a fun conversation today. Let\'s talk more!'
        }
      ];
    }
  };

  return (
    <div className="chatbot-container">
      <div className="chatbot-header">
        <h1>🇯🇵 日本語チャットボット</h1>
        <p>Voice-enabled Japanese conversation assistant</p>
      </div>

      <div className="chat-main-content">
        <div className="chat-messages">
          {messages.filter(message => message.sender !== 'system' && message.role !== 'system').map((message) => (
            <div key={message.id} className={`message ${message.sender || (message.role === 'user' ? 'user' : 'bot')}`}>
              <div className="message-avatar">
                {(message.sender === 'user' || message.role === 'user') ? '👤' : '🤖'}
              </div>
              <div className="message-content">
                <div className="japanese-text">{message.text}</div>
                {message.englishText && (
                  <div className="english-explanation">{message.englishText}</div>
                )}
              </div>
            </div>
          ))}
          
          {isTyping && (
            <div className="message bot">
              <div className="message-avatar">🤖</div>
              <div className="typing-indicator">
                <div className="typing-dot"></div>
                <div className="typing-dot"></div>
                <div className="typing-dot"></div>
              </div>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>

        <div className="chat-sidebar">
          <div className="sidebar-header">
            <h3>💡 Suggested Phrases</h3>
            <p>Click to send quickly</p>
          </div>
          
          <div className="suggested-phrases">
            {suggestedPhrases.map((phrase, index) => (
              <button
                key={`${phrase.japanese}-${index}`}
                className="phrase-button"
                onClick={() => handleSendMessage(phrase.japanese)}
                title={phrase.english}
              >
                <div className="phrase-japanese">{phrase.japanese}</div>
                <div className="phrase-english">{phrase.english}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="chat-input-container">
        <form className="chat-input-form" onSubmit={(e) => e.preventDefault()}>
          <input
            type="text"
            className="chat-input"
            value={isListening ? currentTranscript || inputText : inputText}
            onChange={(e) => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={isListening ? "Speaking... (Click stop when finished)" : "メッセージを入力してください... (Type your message here...)"}
            disabled={isListening}
          />
          
          <button
            type="button"
            className="voice-button"
            onClick={handleVoiceInput}
            title={isListening ? 'Click to stop recording and send message' : 'Click to start voice recording'}
          >
            {isListening ? '🎤' : '🎤'}
          </button>
          
          <button
            type="button"
            className="send-button"
            onClick={() => handleSendMessage()}
            disabled={!inputText.trim() || isListening}
            title="Send message"
          >
            ➤
          </button>
        </form>
      </div>
    </div>
  );
};

export default App;