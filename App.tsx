
import React, { useState, useCallback, useEffect } from 'react'; // AÑADIDO: useEffect
import { editImageWithPrompt } from './services/geminiService';
import { UploadIcon, SparklesIcon, XCircleIcon, LoadingSpinner } from './components/icons';

interface ImageFile {
  dataUrl: string;
  mimeType: string;
}

// AÑADIDO: Función de utilidad para enviar datos de vuelta a Flutter.
// Comprueba si el canal de comunicación existe antes de enviar.
function sendToFlutter(dataObject: object) {
  // 'FlutterChannel' es el nombre del canal que nuestra app Flutter estará escuchando.
  if (window.FlutterChannel && window.FlutterChannel.postMessage) {
    window.FlutterChannel.postMessage(JSON.stringify(dataObject));
    console.log("SUCCESS: Data sent to FlutterChannel.", dataObject);
  } else {
    // Este log es útil para probar en el navegador sin Flutter.
    console.log("FlutterChannel not available. Data to send:", JSON.stringify(dataObject));
  }
}

const Header: React.FC = () => (
  <header className="py-4 px-4 sm:px-8 bg-gray-900/80 backdrop-blur-sm sticky top-0 z-20 border-b border-gray-700">
    <div className="flex items-center justify-between max-w-7xl mx-auto">
      <div className="flex items-center space-x-3">
        <span className="text-2xl">🍌</span>
        <h1 className="text-xl font-bold text-yellow-300">Nano Banana Image Studio</h1>
      </div>
      <p className="hidden md:block text-sm text-gray-400">Image Editing with Gemini 2.5 Flash</p>
    </div>
  </header>
);

interface ImageUploaderProps {
  onImageUpload: (image: ImageFile) => void;
  originalImage: ImageFile | null;
}

const ImageUploader: React.FC<ImageUploaderProps> = ({ onImageUpload, originalImage }) => {
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string;
        onImageUpload({ dataUrl, mimeType: file.type });
      };
      reader.readAsDataURL(file);
    }
    event.target.value = '';
  };

  return (
    <div className="w-full">
      <label htmlFor="image-upload" className="cursor-pointer">
        <div className={`relative group w-full aspect-square border-2 border-dashed border-gray-600 rounded-lg flex flex-col items-center justify-center transition-all duration-300 hover:border-yellow-400 hover:bg-gray-800 ${originalImage ? 'border-solid' : ''}`}>
          {originalImage ? (
            <>
              <img src={originalImage.dataUrl} alt="Original" className="w-full h-full object-contain rounded-lg" />
              <div className="absolute inset-0 bg-black/50 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity rounded-lg">
                <span className="text-white text-lg font-semibold">Change Image</span>
              </div>
            </>
          ) : (
            <>
              <UploadIcon className="w-12 h-12 text-gray-500 group-hover:text-yellow-400 transition-colors" />
              <p className="mt-2 text-gray-400 group-hover:text-white">Click to upload an image</p>
              <p className="text-xs text-gray-500">PNG, JPG, WEBP, etc.</p>
            </>
          )}
        </div>
      </label>
      <input
        id="image-upload"
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
};

// AÑADIDO: Definición de la interfaz global para TypeScript
declare global {
  interface Window {
    setInitialData: (jsonData: string) => void;
    FlutterChannel?: {
      postMessage: (message: string) => void;
    };
  }
}

const App: React.FC = () => {
  const [originalImage, setOriginalImage] = useState<ImageFile | null>(null);
  const [editedImage, setEditedImage] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // AÑADIDO: State para almacenar datos que vienen de Flutter
  const [bookId, setBookId] = useState<string | null>(null);
  const [characterName, setCharacterName] = useState<string | null>(null);

  // AÑADIDO: useEffect para registrar la función global `setInitialData` cuando el componente se monta.
  useEffect(() => {
    window.setInitialData = (jsonData: string) => {
      try {
        console.log("Received data from Flutter:", jsonData);
        const data = JSON.parse(jsonData);
        if (data.initialPrompt) {
          setPrompt(data.initialPrompt);
        }
        // Opcional: si Flutter envía una imagen para editar
        if (data.coverImageUrl) {
            setOriginalImage({ dataUrl: data.coverImageUrl, mimeType: 'image/jpeg' });
        }
        if (data.bookId) {
            setBookId(data.bookId);
        }
        if (data.characterName) {
            setCharacterName(data.characterName);
        }
      } catch (e) {
        console.error("Error parsing initial data from Flutter:", e);
      }
    };
    // Limpieza al desmontar el componente
    return () => {
        delete window.setInitialData;
    }
  }, []); // El array vacío asegura que esto solo se ejecute una vez.

  const handleImageUpload = useCallback((image: ImageFile) => {
    setOriginalImage(image);
    setEditedImage(null);
    setError(null);
  }, []);

  const handleGenerate = async () => {
    if (!originalImage || !prompt.trim()) {
      setError('Please upload an image and enter a prompt.');
      return;
    }
    setIsLoading(true);
    setEditedImage(null);
    setError(null);

    try {
      const base64Data = originalImage.dataUrl.split(',')[1];
      const newImageBase64 = await editImageWithPrompt(base64Data, originalImage.mimeType, prompt);
      
      const newImageDataUrl = `data:${originalImage.mimeType};base64,${newImageBase64}`;
      setEditedImage(newImageDataUrl);

      // AÑADIDO: Llamamos a nuestra función para enviar el resultado a Flutter.
      sendToFlutter({
          eventType: 'fanArtGenerated',
          imageUrl: newImageDataUrl, // La imagen generada en base64
          prompt: prompt,
          bookId: bookId,
          characterName: characterName
      });

    } catch (e: any) {
      console.error('Error generating image:', e);
      setError(`Failed to edit image. ${e.message || 'Please try again.'}`);
    } finally {
      setIsLoading(false);
    }
  };
  
  const handleClear = () => {
      setOriginalImage(null);
      setEditedImage(null);
      setPrompt('');
      setError(null);
      setIsLoading(false);
  }

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col">
      <Header />
      <main className="flex-grow p-4 sm:p-8 flex items-center justify-center">
        <div className="w-full max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Controls Column */}
          <div className="lg:col-span-4 flex flex-col space-y-6">
            <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
              <h2 className="text-lg font-semibold text-yellow-300 mb-4">1. Upload Image</h2>
              <ImageUploader onImageUpload={handleImageUpload} originalImage={originalImage} />
            </div>

            <div className="bg-gray-800 p-6 rounded-xl shadow-lg">
              <h2 className="text-lg font-semibold text-yellow-300 mb-4">2. Describe Your Edit</h2>
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., 'Add a retro filter', 'Make the background a snowy mountain', 'Change the car's color to blue'"
                className="w-full h-32 p-3 bg-gray-700 border border-gray-600 rounded-md focus:ring-2 focus:ring-yellow-400 focus:outline-none transition resize-none disabled:opacity-50"
                disabled={!originalImage || isLoading}
              />
            </div>
            
            {error && (
              <div className="flex items-start space-x-2 text-red-400 bg-red-900/30 p-3 rounded-md">
                <XCircleIcon className="w-5 h-5 mt-0.5 flex-shrink-0" />
                <p className="text-sm">{error}</p>
              </div>
            )}

            <div className="flex flex-col sm:flex-row space-y-3 sm:space-y-0 sm:space-x-4">
              <button
                onClick={handleGenerate}
                disabled={!originalImage || !prompt || isLoading}
                className="flex-1 inline-flex items-center justify-center px-6 py-3 border border-transparent text-base font-medium rounded-md shadow-sm text-gray-900 bg-yellow-400 hover:bg-yellow-500 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-yellow-400 focus:ring-offset-gray-900 disabled:bg-gray-600 disabled:cursor-not-allowed transition-colors"
              >
                {isLoading ? (
                    <>
                        <LoadingSpinner className="w-5 h-5 mr-3" />
                        Generating...
                    </>
                ) : (
                    <>
                        <SparklesIcon className="w-5 h-5 mr-3" />
                        Generate
                    </>
                )}
              </button>
              <button
                onClick={handleClear}
                className="px-6 py-3 border border-gray-600 text-base font-medium rounded-md text-gray-300 hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 focus:ring-offset-gray-900 transition-colors"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Result Column */}
          <div className="lg:col-span-8 bg-gray-800 p-6 rounded-xl shadow-lg flex items-center justify-center">
            <div className="w-full aspect-video bg-black/20 rounded-lg flex items-center justify-center relative">
              {isLoading && (
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-gray-800/80 rounded-lg z-10">
                  <LoadingSpinner className="w-12 h-12 text-yellow-400" />
                  <p className="mt-4 text-lg">AI is working its magic...</p>
                  <p className="text-sm text-gray-400">This may take a moment.</p>
                </div>
              )}
              {!editedImage && !isLoading && (
                <div className="text-center text-gray-500">
                  <SparklesIcon className="w-16 h-16 mx-auto" />
                  <p className="mt-4 text-lg">Your edited image will appear here</p>
                </div>
              )}
              {editedImage && (
                <img src={editedImage} alt="Edited" className="max-w-full max-h-full object-contain rounded-md" />
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default App;
