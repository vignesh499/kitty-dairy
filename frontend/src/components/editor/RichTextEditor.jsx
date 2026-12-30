import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import { TextStyle } from '@tiptap/extension-text-style';
import { FontFamily } from '@tiptap/extension-font-family';
import TextAlign from '@tiptap/extension-text-align';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import Placeholder from '@tiptap/extension-placeholder';
import Image from '@tiptap/extension-image';
import { FontSize } from './FontSize';
import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { compressImage } from '../../utils/compressImage';
import {
  Bold, Italic, Underline as UnderlineIcon, AlignLeft, AlignCenter,
  AlignRight, Highlighter, List, ListOrdered, Undo, Redo, Image as ImageIcon, Loader2
} from 'lucide-react';

const FONTS = [
  { label: 'Nunito', value: 'Nunito, sans-serif' },
  { label: 'Playfair Display', value: '"Playfair Display", serif' },
  { label: 'Dancing Script', value: '"Dancing Script", cursive' },
  { label: 'Lato', value: 'Lato, sans-serif' },
  { label: 'Poppins', value: 'Poppins, sans-serif' },
  { label: 'Merriweather', value: 'Merriweather, serif' },
  { label: 'Pacifico', value: 'Pacifico, cursive' },
  { label: 'Quicksand', value: 'Quicksand, sans-serif' },
  { label: 'Comic Sans MS', value: '"Comic Sans MS", "Comic Sans", cursive' },
  { label: 'Courier New', value: '"Courier New", Courier, monospace' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", Helvetica, sans-serif' },
  { label: 'Caveat', value: 'Caveat, cursive' },
  { label: 'Indie Flower', value: '"Indie Flower", cursive' },
];

const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36, 40, 48];

const ToolbarButton = ({ onClick, active, title, children, disabled }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    title={title}
    className={`p-1.5 rounded-lg transition-all duration-150 text-sm
      ${active
        ? 'bg-gradient-to-r from-pink-200 to-purple-200 text-purple-700 shadow-inner'
        : 'text-purple-500 hover:bg-pink-50 hover:text-pink-600'
      }
      ${disabled ? 'opacity-40 cursor-not-allowed' : ''}
    `}
  >
    {children}
  </button>
);

export default function RichTextEditor({ content, onChange, onEditorReady, paperStyle = 'plain' }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false }),
      Underline,
      TextStyle,
      FontFamily.configure({ types: ['textStyle'] }),
      FontSize,
      TextAlign.configure({ types: ['paragraph', 'heading'] }),
      Color.configure({ types: ['textStyle'] }),
      Highlight.configure({ multicolor: true }),
      Image.configure({ inline: true, allowBase64: true }),
      Placeholder.configure({
        placeholder: 'Dear Diary... write your heart out today 💕',
      }),
    ],
    content,
    onUpdate: ({ editor }) => {
      onChange(editor.getHTML());
    },
    editorProps: {
      attributes: {
        class: 'ProseMirror focus:outline-none',
      },
    },
  });

  const fileInputRef = useRef(null);
  const [uploadingImg, setUploadingImg] = useState(false);

  const handleImageUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length || !editor) return;

    setUploadingImg(true);
    try {
      let added = 0;
      for (const file of files) {
        if (!file.type.startsWith('image/')) {
          toast.error(`${file.name} is not an image.`);
          continue;
        }
        if (file.size > 15 * 1024 * 1024) {
          toast.error(`${file.name} is too large (max 15MB).`);
          continue;
        }
        const compressed = await compressImage(file, { maxWidth: 1200, maxHeight: 1200, quality: 0.8 });
        editor.chain().focus().setImage({ src: compressed }).run();
        added++;
      }
      if (added > 0) {
        toast.success(added === 1 ? 'Photo added! 📸' : `${added} photos added! 📸`);
      }
    } catch {
      toast.error('Could not add photo. Please try another image.');
    } finally {
      setUploadingImg(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Pass editor up
  useEffect(() => {
    if (editor && onEditorReady) {
      onEditorReady(editor);
    }
  }, [editor, onEditorReady]);

  // Sync external content changes (TipTap v3 expects options object { emitUpdate: false })
  useEffect(() => {
    if (editor && content !== undefined && editor.getHTML() !== content) {
      editor.commands.setContent(content || '', { emitUpdate: false });
    }
  }, [content, editor]);

  if (!editor) return null;

  return (
    <div className="flex flex-col gap-2 w-full max-w-full overflow-hidden">
      {/* Toolbar */}
      <div className="flex items-center gap-1 p-2 bg-white/60 backdrop-blur-sm rounded-xl border border-pink-100 overflow-x-auto hide-scrollbar w-full">
        
        {/* History */}
        <ToolbarButton onClick={() => editor.chain().focus().undo().run()} title="Undo" disabled={!editor.can().undo()}>
          <Undo size={15} />
        </ToolbarButton>
        <ToolbarButton onClick={() => editor.chain().focus().redo().run()} title="Redo" disabled={!editor.can().redo()}>
          <Redo size={15} />
        </ToolbarButton>

        <div className="w-px h-5 bg-pink-200 mx-1" />

        {/* Text style */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBold().run()}
          active={editor.isActive('bold')}
          title="Bold"
        >
          <Bold size={15} />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleItalic().run()}
          active={editor.isActive('italic')}
          title="Italic"
        >
          <Italic size={15} />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleUnderline().run()}
          active={editor.isActive('underline')}
          title="Underline"
        >
          <UnderlineIcon size={15} />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleHighlight({ color: '#fce4ec' }).run()}
          active={editor.isActive('highlight')}
          title="Highlight"
        >
          <Highlighter size={15} />
        </ToolbarButton>

        <div className="w-px h-5 bg-pink-200 mx-1" />

        {/* Align */}
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign('left').run()}
          active={editor.isActive({ textAlign: 'left' })}
          title="Align Left"
        >
          <AlignLeft size={15} />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign('center').run()}
          active={editor.isActive({ textAlign: 'center' })}
          title="Align Center"
        >
          <AlignCenter size={15} />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().setTextAlign('right').run()}
          active={editor.isActive({ textAlign: 'right' })}
          title="Align Right"
        >
          <AlignRight size={15} />
        </ToolbarButton>

        <div className="w-px h-5 bg-pink-200 mx-1" />

        {/* Lists */}
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleBulletList().run()}
          active={editor.isActive('bulletList')}
          title="Bullet List"
        >
          <List size={15} />
        </ToolbarButton>
        <ToolbarButton
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
          active={editor.isActive('orderedList')}
          title="Numbered List"
        >
          <ListOrdered size={15} />
        </ToolbarButton>

        <div className="w-px h-5 bg-pink-200 mx-1" />

        {/* Image Upload (supports multiple photos + auto-compression) */}
        <input
          type="file"
          accept="image/*"
          multiple
          ref={fileInputRef}
          onChange={handleImageUpload}
          className="hidden"
        />
        <ToolbarButton
          onClick={() => fileInputRef.current?.click()}
          disabled={uploadingImg}
          title="Insert Photo(s)"
        >
          {uploadingImg ? <Loader2 size={15} className="animate-spin" /> : <ImageIcon size={15} />}
        </ToolbarButton>

        <div className="w-px h-5 bg-pink-200 mx-1" />

        {/* Text Color — preset swatches */}
        <div className="flex items-center gap-1 ml-1">
          {[
            '#4a3f5c', // default dark purple
            '#ec4899', // pink
            '#a855f7', // purple
            '#3b82f6', // blue
            '#10b981', // green
            '#f59e0b', // amber
            '#ef4444', // red
            '#ffffff', // white
          ].map(color => (
            <button
              key={color}
              type="button"
              title={`Text color: ${color}`}
              onClick={() => editor.chain().focus().setColor(color).run()}
              style={{ background: color }}
              className={`w-4 h-4 rounded-full border transition-transform hover:scale-125
                ${color === '#ffffff' ? 'border-pink-200' : 'border-white/60'}
                ${editor.isActive('textStyle', { color }) ? 'ring-2 ring-pink-400 ring-offset-1 scale-125' : ''}`}
            />
          ))}
        </div>
      </div>

      {/* Editor Area */}
      <div
        className={`bg-white/50 backdrop-blur-sm rounded-xl border border-pink-100 min-h-[400px]
                   focus-within:border-pink-300 focus-within:ring-2 focus-within:ring-pink-100
                   transition-all duration-200 overflow-hidden
                   ${paperStyle === 'lined' ? 'paper-lined' : paperStyle === 'dots' ? 'paper-dots' : ''}`}
      >
        <EditorContent editor={editor} className="h-full" />
      </div>
    </div>
  );
}
