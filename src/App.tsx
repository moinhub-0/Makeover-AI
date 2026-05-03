import { useState, useRef, useEffect } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Upload, Sparkles, Send, Loader2, Download } from 'lucide-react';
import Markdown from 'react-markdown';
import { AnimatePresence, motion } from 'motion/react';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const STYLES = ["Mid-Century Modern", "Scandinavian", "Industrial", "Bohemian", "Minimalist", "Japandi", "Coastal"];

export default function App() {
  const [originalImage, setOriginalImage] = useState<string | null>(null);
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [activeStyle, setActiveStyle] = useState<string | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant', text: string }[]>([]);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chatBottomRef.current) {
      chatBottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isGenerating]);

  async function handleImageEdit(base64: string, prompt: string) {
    const mimeType = base64.match(/data:(.*?);base64/)?.[1] || 'image/jpeg';
    const data = base64.split(',')[1];

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [
          { inlineData: { data, mimeType } },
          { text: prompt },
        ],
      },
    });

    for (const part of response.candidates?.[0]?.content?.parts || []) {
      if (part.inlineData) {
        return `data:${part.inlineData.mimeType || 'image/png'};base64,${part.inlineData.data}`;
      }
    }
    throw new Error("No image returned from Gemini.");
  }

  async function handleChatDocs(prompt: string) {
    const response = await ai.models.generateContent({
      model: 'gemini-3-flash-preview',
      contents: prompt,
      config: {
        systemInstruction: "You are an expert AI interior designer. The user is refining their room. Acknowledge what changes were made visually, but most importantly, search for real, shoppable product links for the furniture or decor they mentioned and provide them as nicely formatted markdown lists.",
        tools: [{ googleSearch: {} }],
        toolConfig: { includeServerSideToolInvocations: true }
      }
    });
    return response.text;
  }

  const handleUpload = (b64: string) => {
    setOriginalImage(b64);
    setGeneratedImage(b64);
    setMessages([
       { role: 'assistant', text: "Your space looks great! Choose a preset style to reimagine the room, or tell me exactly what changes you'd like to see." }
    ]);
  };

  const handleStyleSelect = async (style: string) => {
    if (!originalImage || isGenerating) return;
    setActiveStyle(style);
    setIsGenerating(true);
    try {
      const prompt = `Reimagine this room in ${style} style. Keep the basic architecture and layout intact, but give it a complete ${style} makeover with new furniture, decor, and lighting.`;
      const newImg = await handleImageEdit(originalImage, prompt);
      setGeneratedImage(newImg);
      setMessages(prev => [...prev, { role: 'assistant', text: `Here's your room reimagined in a beautiful **${style}** style! Let me know if you want to tweak anything (like changing the rug color or the sofa).` }]);
    } catch (e) {
      console.error(e);
      alert("Failed to generate image.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || isGenerating || !originalImage) return;

    const userText = chatInput.trim();
    setChatInput('');
    setMessages(prev => [...prev, { role: 'user', text: userText }]);
    setIsGenerating(true);

    try {
      const promptForImage = `Modify the room based on the following instruction, keep everything else similar to the original: "${userText}"`;
      
      const [newImg, chatRes] = await Promise.all([
        handleImageEdit(generatedImage || originalImage, promptForImage),
        handleChatDocs(userText)
      ]);

      setGeneratedImage(newImg);
      setMessages(prev => [...prev, { role: 'assistant', text: chatRes || "Done! I've updated the room." }]);
    } catch (e) {
      console.error(e);
      alert("Something went wrong while applying the changes.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReset = () => {
    setOriginalImage(null);
    setGeneratedImage(null);
    setMessages([]);
    setActiveStyle(null);
  };

  const handleDownload = () => {
    if (!generatedImage) return;
    const link = document.createElement('a');
    link.href = generatedImage;
    link.download = `reimagined-room-${Date.now()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="min-h-screen pb-20 p-4 md:p-8">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
               <Sparkles className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-gray-900">Makeover AI</h1>
          </div>
          {originalImage && (
             <button onClick={handleReset} className="text-sm font-medium text-gray-500 hover:text-gray-900 transition-colors">Start Over</button>
          )}
        </header>

        <main>
          <AnimatePresence mode="wait">
            {!originalImage ? (
              <motion.div key="upload" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}>
                <UploadScreen onUpload={handleUpload} />
              </motion.div>
            ) : (
              <motion.div key="editor" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-10">
                
                {/* Visualizer */}
                <div className="space-y-4">
                  <CompareSlider original={originalImage} generated={generatedImage || originalImage} />
                  <div className="grid grid-cols-3 items-center">
                     <div></div>
                     <div className="flex items-center justify-center gap-4 text-xs font-medium text-gray-400 uppercase tracking-widest">
                       <span>Original</span>
                       <div className="w-8 h-[1px] bg-gray-300"></div>
                       <span className="text-blue-600">Reimagined</span>
                     </div>
                     <div className="flex justify-end">
                       {generatedImage && generatedImage !== originalImage && (
                         <button 
                            onClick={handleDownload}
                            className="flex items-center gap-2 px-3 py-1.5 md:px-4 md:py-2 text-xs md:text-sm font-medium text-gray-700 bg-white border border-gray-200 rounded-lg md:rounded-full hover:bg-gray-50 hover:border-gray-300 transition-colors shadow-sm"
                         >
                           <Download className="w-4 h-4" />
                           Download
                         </button>
                       )}
                     </div>
                  </div>
                </div>

                {/* Preset Styles */}
                <div className="space-y-4">
                  <h2 className="text-sm font-semibold text-gray-900 uppercase tracking-wider">Try a preset style</h2>
                  <div className="flex flex-wrap gap-2">
                    {STYLES.map(s => (
                      <button 
                        key={s}
                        onClick={() => handleStyleSelect(s)}
                        disabled={isGenerating}
                        className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all ${
                          activeStyle === s 
                            ? 'bg-gray-900 text-white shadow-md' 
                            : 'bg-white border border-gray-200 text-gray-700 hover:border-gray-400 disabled:opacity-50 disabled:hover:border-gray-200'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Chat Interface */}
                <div className="bg-white rounded-3xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                  {/* Messages */}
                  <div className="h-80 overflow-y-auto p-6 space-y-6 bg-gray-50/50">
                    {messages.map((m, i) => (
                      <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[90%] md:max-w-[75%] rounded-2xl px-5 py-4 ${
                          m.role === 'user' 
                            ? 'bg-blue-600 text-white rounded-tr-sm' 
                            : 'bg-white shadow-sm border border-gray-100 text-gray-800 rounded-tl-sm'
                        }`}>
                          {m.role === 'assistant' ? (
                            <div className="markdown-body text-[15px] leading-relaxed"><Markdown>{m.text}</Markdown></div>
                          ) : (
                            <p className="text-[15px] leading-relaxed">{m.text}</p>
                          )}
                        </div>
                      </div>
                    ))}
                    {isGenerating && (
                      <div className="flex justify-start">
                        <div className="bg-white shadow-sm border border-gray-100 rounded-2xl rounded-tl-sm px-5 py-4 flex gap-3 items-center">
                          <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                          <span className="text-[15px] font-medium text-gray-600">Reimagining your space...</span>
                        </div>
                      </div>
                    )}
                    <div ref={chatBottomRef} />
                  </div>
                  
                  {/* Input form */}
                  <div className="p-4 bg-white border-t border-gray-100">
                    <form onSubmit={handleChatSubmit} className="relative">
                      <input 
                        type="text" 
                        disabled={isGenerating}
                        value={chatInput}
                        onChange={e => setChatInput(e.target.value)}
                        placeholder="Refine design (e.g. keep layout but make rug blue)..."
                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl pl-5 pr-14 py-4 text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 focus:bg-white transition-all disabled:opacity-50"
                      />
                      <button 
                        type="submit" 
                        disabled={!chatInput.trim() || isGenerating}
                        className="absolute right-2 top-2 bottom-2 aspect-square flex items-center justify-center bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:bg-gray-200 disabled:text-gray-400 transition-colors"
                      >
                        <Send className="w-5 h-5" />
                      </button>
                    </form>
                  </div>
                </div>

              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}

function UploadScreen({ onUpload }: { onUpload: (b: string) => void }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  const handleFile = (f: File) => {
    setIsLoading(true);
    const reader = new FileReader();
    reader.onload = () => {
      onUpload(reader.result as string);
    };
    reader.readAsDataURL(f);
  };
  
  return (
    <div 
      className={`relative w-full aspect-[4/3] md:aspect-video rounded-[2rem] flex flex-col items-center justify-center transition-all duration-300 ${isDragging ? 'border-4 border-blue-500 border-dashed bg-blue-50/50' : 'border border-gray-200 bg-white hover:border-gray-300 shadow-sm'}`}
      onDragOver={e => { e.preventDefault(); setIsDragging(true); }}
      onDragLeave={() => setIsDragging(false)}
      onDrop={e => {
        e.preventDefault();
        setIsDragging(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFile(f);
      }}
    >
      {isLoading ? (
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 animate-spin text-blue-600" />
          <p className="text-gray-500 font-medium">Processing photo...</p>
        </div>
      ) : (
        <>
          <div className="w-20 h-20 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mb-6 shadow-sm">
            <Upload className="w-10 h-10" />
          </div>
          <h3 className="text-2xl font-semibold text-gray-900 mb-2 tracking-tight">Upload your room</h3>
          <p className="text-gray-500 mb-8 font-medium">Drop a photo here or click to browse</p>
          <label className="px-8 py-3.5 bg-gray-900 hover:bg-gray-800 text-white rounded-full font-medium cursor-pointer transition-colors shadow-md hover:shadow-lg">
            Choose Photo
            <input type="file" className="hidden" accept="image/*" onChange={e => {
              if (e.target.files?.[0]) handleFile(e.target.files[0]);
            }} />
          </label>
        </>
      )}
    </div>
  );
}

function CompareSlider({ original, generated }: { original: string; generated: string }) {
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDrag = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    let x = clientX - rect.left;
    x = Math.max(0, Math.min(x, rect.width));
    setSliderPos((x / rect.width) * 100);
  };

  return (
    <div 
      ref={containerRef}
      className={`relative w-full aspect-[4/3] md:aspect-video rounded-[2rem] overflow-hidden bg-gray-100 shadow-md border border-gray-200 select-none ${isDragging ? 'cursor-grabbing' : 'cursor-ew-resize'}`}
      style={{ touchAction: 'none' }}
      onPointerDown={(e) => {
        setIsDragging(true);
        handleDrag(e.clientX);
      }}
      onPointerMove={(e) => {
        if (isDragging) handleDrag(e.clientX);
      }}
      onPointerUp={() => setIsDragging(false)}
      onPointerLeave={() => setIsDragging(false)}
    >
      <img src={original} className="absolute inset-0 w-full h-full object-cover pointer-events-none" alt="Original" />
      
      <div 
        className="absolute inset-0 w-full h-full pointer-events-none" 
        style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
      >
        <img src={generated} className="absolute inset-0 w-full h-full object-cover" alt="Generated" />
      </div>
      
      <div 
        className="absolute top-0 bottom-0 w-1.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.3)] flex items-center justify-center -translate-x-1/2"
        style={{ left: `${sliderPos}%` }} 
      >
        <div className="w-8 h-8 md:w-10 md:h-10 bg-white rounded-full flex flex-col items-center justify-center shadow-md border border-gray-100 pointer-events-none">
          <div className="flex gap-1">
             <div className="w-0.5 h-3 md:h-4 bg-gray-300 rounded-full"></div>
             <div className="w-0.5 h-3 md:h-4 bg-gray-300 rounded-full"></div>
          </div>
        </div>
      </div>
    </div>
  );
}

