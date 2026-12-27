import React, { useRef } from 'react';
import { FolderOpen } from 'lucide-react';

interface PWAAndroidActionButtonsProps {
  onOpenFile?: (files: File[]) => void;
  variant?: 'header' | 'hero' | 'mobile-bar';
  className?: string;
}

export const PWAAndroidActionButtons: React.FC<PWAAndroidActionButtonsProps> = ({
  onOpenFile,
  className = ''
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!onOpenFile) return null;

  const handleOpenFileClick = () => {
    if (fileInputRef.current) {
      fileInputRef.current.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0 && onOpenFile) {
      const files = Array.from(e.target.files);
      onOpenFile(files);
      e.target.value = '';
    }
  };

  const supportedExtensions = ".svga,.svg,.vap,.mp4,.webp,.gif,.apng,.png,.json,.lottie,.pag,.webm,.mov";

  return (
    <div className={`flex items-center ${className}`}>
      <input
        ref={fileInputRef}
        type="file"
        accept={supportedExtensions}
        multiple
        className="hidden"
        onChange={handleFileChange}
      />

      <button
        type="button"
        onClick={handleOpenFileClick}
        className="flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#7c5cff]/25 to-[#5a2fd0]/25 hover:from-[#7c5cff]/40 hover:to-[#5a2fd0]/40 text-[#ece3ff] hover:text-white border border-[#7c5cff]/45 hover:border-[#b79cff]/70 transition-all font-bold text-xs shrink-0 shadow-[0_4px_14px_rgba(124,92,255,0.2)] active:scale-95 cursor-pointer"
        title="فتح ملف من هاتفك أو جهازك"
      >
        <FolderOpen className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#b79cff] shrink-0" />
        <span className="font-arabic font-extrabold whitespace-nowrap">فتح ملف</span>
      </button>
    </div>
  );
};
