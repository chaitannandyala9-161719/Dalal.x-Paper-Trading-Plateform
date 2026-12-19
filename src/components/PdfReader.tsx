import React, { useEffect, useRef, useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Loader2,
  ScrollText,
  Square,
  ZoomIn,
  ZoomOut,
  AlertCircle,
} from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

interface PdfPageCanvasProps {
  pdf: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  zoom: number;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({ pdf, pageNumber, width, zoom }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let renderTask: RenderTask | null = null;

    const renderPage = async () => {
      try {
        setRendering(true);
        const page = await pdf.getPage(pageNumber);
        if (cancelled) return;

        const canvas = canvasRef.current;
        if (!canvas) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetCssWidth = Math.max(240, width * zoom);
        const scale = targetCssWidth / baseViewport.width;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(targetCssWidth)}px`;
        canvas.style.height = `${Math.floor((baseViewport.height / baseViewport.width) * targetCssWidth)}px`;

        renderTask = page.render({ canvas, viewport });
        await renderTask.promise;
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          console.error(`Failed to render PDF page ${pageNumber}:`, err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdf, pageNumber, width, zoom]);

  return (
    <div className="relative flex flex-col items-center">
      <div className="relative rounded-lg overflow-hidden shadow-md border border-slate-300 dark:border-slate-700 bg-white">
        <canvas ref={canvasRef} className="block max-w-none" />
        {rendering && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/70">
            <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
          </div>
        )}
      </div>
      <span className="mt-1.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
        Page {pageNumber} of {pdf.numPages}
      </span>
    </div>
  );
};

interface PdfReaderProps {
  url: string;
  title: string;
  downloadFilename?: string;
}

export const PdfReader: React.FC<PdfReaderProps> = ({ url, title, downloadFilename }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState<'single' | 'all'>('single');
  const [zoom, setZoom] = useState(1);
  const [containerWidth, setContainerWidth] = useState(720);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retryTick, setRetryTick] = useState(0);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      const next = Math.max(260, Math.min(860, el.clientWidth - 28));
      setContainerWidth(next);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let active = true;
    const loadingTask = pdfjsLib.getDocument({ url });

    setLoading(true);
    setError(null);
    setPdf(null);

    loadingTask.promise
      .then((doc) => {
        if (!active) return;
        setPdf(doc);
        setNumPages(doc.numPages);
        setCurrentPage(1);
      })
      .catch((err) => {
        if (!active) return;
        console.error('PDF load failed:', err);
        setError('Could not display the PDF inside the reader. Please retry or download it.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
      loadingTask.destroy();
    };
  }, [url, retryTick]);

  const goPrev = () => setCurrentPage((p) => Math.max(1, p - 1));
  const goNext = () => setCurrentPage((p) => Math.min(numPages || 1, p + 1));

  return (
    <div className="border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 bg-white dark:bg-[#0E1420] border-b border-slate-200 dark:border-slate-800 text-xs">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={goPrev}
            disabled={viewMode === 'all' || currentPage <= 1 || !pdf}
            aria-label="Previous page"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-2 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200">
            {pdf ? `${currentPage} / ${numPages}` : '— / —'}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={viewMode === 'all' || currentPage >= numPages || !pdf}
            aria-label="Next page"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 text-slate-700 dark:text-slate-200"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.75, Math.round((z - 0.15) * 100) / 100))}
            aria-label="Zoom out"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="px-2 py-1 rounded-md border border-slate-300 dark:border-slate-700 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {Math.round(zoom * 100)}%
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, Math.round((z + 0.15) * 100) / 100))}
            aria-label="Zoom in"
            className="p-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'single' ? 'all' : 'single'))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200"
          >
            {viewMode === 'single' ? (
              <>
                <ScrollText className="w-3.5 h-3.5" />
                <span>All Pages</span>
              </>
            ) : (
              <>
                <Square className="w-3.5 h-3.5" />
                <span>Single Page</span>
              </>
            )}
          </button>

          <a
            href={url}
            download={downloadFilename || true}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Download</span>
          </a>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-700 dark:text-slate-200"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">New Tab</span>
          </a>
        </div>
      </div>

      {/* Canvas Viewport */}
      <div
        ref={containerRef}
        aria-label={title}
        className="p-3.5 overflow-x-auto overflow-y-auto max-h-[760px] flex flex-col items-center gap-5"
      >
        {loading && (
          <div className="py-16 flex flex-col items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
            <span>Loading {title}...</span>
          </div>
        )}

        {error && (
          <div className="my-8 max-w-md w-full p-4 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 space-y-3">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setRetryTick((n) => n + 1)}
                className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-semibold"
              >
                Retry
              </button>
              <a
                href={url}
                download={downloadFilename || true}
                className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 font-semibold"
              >
                Download PDF
              </a>
            </div>
          </div>
        )}

        {!loading && !error && pdf && viewMode === 'single' && (
          <PdfPageCanvas
            pdf={pdf}
            pageNumber={currentPage}
            width={containerWidth}
            zoom={zoom}
          />
        )}

        {!loading && !error && pdf && viewMode === 'all' &&
          Array.from({ length: numPages }, (_, i) => i + 1).map((pageNum) => (
            <PdfPageCanvas
              key={pageNum}
              pdf={pdf}
              pageNumber={pageNum}
              width={containerWidth}
              zoom={zoom}
            />
          ))}
      </div>

      {/* Bottom quick pagination when in single-page mode */}
      {!loading && !error && pdf && viewMode === 'single' && numPages > 1 && (
        <div className="px-3 py-2.5 bg-white dark:bg-[#0E1420] border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={goPrev}
            disabled={currentPage <= 1}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium disabled:opacity-40"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Previous</span>
          </button>
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            Page {currentPage} of {numPages}
          </span>
          <button
            type="button"
            onClick={goNext}
            disabled={currentPage >= numPages}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white font-semibold disabled:opacity-40"
          >
            <span>Next Page</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
