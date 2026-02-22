'use client'

import React, { useState, useCallback, useRef } from 'react'
import { callAIAgent, uploadFiles } from '@/lib/aiAgent'
import { cn } from '@/lib/utils'
import {
  FiFileText, FiNavigation, FiFile, FiCheckCircle, FiBarChart2,
  FiUpload, FiAlertTriangle, FiClock, FiPlay, FiRefreshCw,
  FiChevronRight, FiShield, FiDollarSign, FiAnchor, FiPackage,
  FiUser, FiMapPin, FiHash, FiCalendar, FiPercent, FiActivity,
  FiTrendingUp, FiTarget, FiInfo, FiXCircle, FiArrowRight
} from 'react-icons/fi'

// ── Agent IDs ──
const AGENT_IDS = {
  extraction: '6999ce3980d993c990b4d30d',
  routing: '6999ce395c18d73bd81b8c15',
  preparation: '6999ce3af7ce79af9b52a5f7',
  approval: '6999ce3afdb12766dbc01a31',
  analysis: '6999ce3af7ce79af9b52a5f9',
}

// ── Types ──
type StepStatus = 'idle' | 'processing' | 'completed' | 'error'

interface LogEntry {
  step: string
  timestamp: string
  status: 'info' | 'success' | 'error' | 'processing'
  message: string
}

const STEPS = [
  { name: 'Document Extraction', icon: FiFileText, key: 'extraction' },
  { name: 'Smart Routing', icon: FiNavigation, key: 'routing' },
  { name: 'Document Preparation', icon: FiFile, key: 'preparation' },
  { name: 'Approval', icon: FiCheckCircle, key: 'approval' },
  { name: 'Analysis', icon: FiBarChart2, key: 'analysis' },
] as const

const PLACEHOLDER_TEXT = `Trust Receipt Application

Applicant: Global Imports Pte Ltd
Registration No: 201234567K
Address: 10 Marina Boulevard, #28-01, Singapore 018983
Contact Person: James Wong, Trade Finance Manager

LC Reference: LC-2025-SG-00891
Issuing Bank: DBS Bank, Singapore
LC Amount: USD 850,000.00
LC Currency: USD

Goods: Electronic Components (Integrated Circuits)
Commodity Type: Semiconductor ICs
Quantity: 50,000 units
Unit Price: USD 15.00
Total Value: USD 750,000.00
HS Code: 8542.31

TR Tenor: 90 days
TR Amount Requested: USD 750,000.00
TR Currency: USD

Bill of Lading: BL-2025-0345
Vessel: MV Pacific Star
Port of Loading: Shanghai, China
Port of Discharge: Singapore
Shipment Date: 2025-02-15

Invoice No: INV-2025-8821
Insurance Policy: POL-SG-2025-4490
Account Number: 003-901234-01
Branch Code: 7171`

// ── Helper Components ──
function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn('inline-block animate-spin rounded-full border-2 border-current border-t-transparent', className)} />
  )
}

function StatusBadge({ status, label }: { status: string; label: string }) {
  const colorMap: Record<string, string> = {
    STANDARD: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    ENHANCED: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    ESCALATED: 'bg-orange-500/20 text-orange-400 border-orange-500/30',
    REJECTED: 'bg-red-500/20 text-red-400 border-red-500/30',
    APPROVED: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    'CONDITIONALLY APPROVED': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    'CONDITIONALLY_APPROVED': 'bg-amber-500/20 text-amber-400 border-amber-500/30',
  }
  const upper = label?.toUpperCase() || ''
  const matched = Object.keys(colorMap).find(k => upper.includes(k))
  const color = matched ? colorMap[matched] : 'bg-slate-500/20 text-slate-400 border-slate-500/30'
  return (
    <span className={cn('inline-flex items-center px-3 py-1.5 rounded-md text-sm font-semibold border', color)}>
      {label || 'N/A'}
    </span>
  )
}

function DataCard({ title, icon: Icon, children, className }: {
  title: string; icon: React.ElementType; children: React.ReactNode; className?: string
}) {
  return (
    <div className={cn('bg-slate-800/60 border border-slate-700/50 rounded-lg p-4', className)}>
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-700/40">
        <Icon className="w-4 h-4 text-blue-400" />
        <h4 className="text-sm font-semibold text-slate-200">{title}</h4>
      </div>
      {children}
    </div>
  )
}

function DataRow({ label, value }: { label: string; value?: string }) {
  if (!value || value === 'N/A' || value === 'sample string') return null
  return (
    <div className="flex justify-between items-start py-1.5 gap-3">
      <span className="text-xs text-slate-400 shrink-0">{label}</span>
      <span className="text-xs text-slate-200 text-right break-words max-w-[65%]">{value}</span>
    </div>
  )
}

function ComplianceRow({ label, value }: { label: string; value?: string }) {
  const upper = (value || '').toUpperCase()
  const isPassed = upper.includes('PASS') || upper.includes('CLEAR') || upper.includes('VERIFIED') || upper.includes('VALID') || upper.includes('LOW') || upper.includes('COMPLIANT') || upper.includes('NO MATCH') || upper.includes('NEGATIVE') || upper.includes('NONE')
  const isFailed = upper.includes('FAIL') || upper.includes('FLAG') || upper.includes('HIGH') || upper.includes('HIT') || upper.includes('POSITIVE') || upper.includes('REJECT')
  return (
    <div className="flex items-center justify-between py-2 border-b border-slate-700/30 last:border-0">
      <span className="text-xs text-slate-300">{label}</span>
      <span className={cn(
        'text-xs font-medium px-2 py-0.5 rounded',
        isPassed ? 'bg-emerald-500/15 text-emerald-400' :
        isFailed ? 'bg-red-500/15 text-red-400' :
        'bg-slate-600/30 text-slate-300'
      )}>
        {value || 'N/A'}
      </span>
    </div>
  )
}

function ProgressBar({ value }: { value: number }) {
  return (
    <div className="w-full bg-slate-700/50 rounded-full h-2.5 overflow-hidden">
      <div
        className={cn(
          'h-full rounded-full transition-all duration-500',
          value >= 80 ? 'bg-emerald-500' : value >= 50 ? 'bg-amber-500' : 'bg-red-500'
        )}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  )
}

function RiskMeter({ score }: { score: number }) {
  const color = score <= 30 ? 'text-emerald-400' : score <= 60 ? 'text-amber-400' : 'text-red-400'
  const bgColor = score <= 30 ? 'stroke-emerald-500' : score <= 60 ? 'stroke-amber-500' : 'stroke-red-500'
  const radius = 40
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (score / 100) * circumference
  return (
    <div className="flex flex-col items-center">
      <svg width="100" height="100" viewBox="0 0 100 100" className="-rotate-90">
        <circle cx="50" cy="50" r={radius} fill="none" stroke="#334155" strokeWidth="8" />
        <circle cx="50" cy="50" r={radius} fill="none" className={bgColor} strokeWidth="8"
          strokeDasharray={circumference} strokeDashoffset={offset} strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 0.5s ease' }} />
      </svg>
      <span className={cn('text-2xl font-bold -mt-16 mb-8', color)}>{score}</span>
      <span className="text-xs text-slate-400">Risk Score</span>
    </div>
  )
}

// ── Main Page ──
export default function Page() {
  const [currentStep, setCurrentStep] = useState(0)
  const [inputText, setInputText] = useState('')
  const [stepStatuses, setStepStatuses] = useState<Record<number, StepStatus>>({
    0: 'idle', 1: 'idle', 2: 'idle', 3: 'idle', 4: 'idle'
  })
  const [extractionData, setExtractionData] = useState<Record<string, any> | null>(null)
  const [routingData, setRoutingData] = useState<Record<string, any> | null>(null)
  const [documentData, setDocumentData] = useState<Record<string, any> | null>(null)
  const [approvalData, setApprovalData] = useState<Record<string, any> | null>(null)
  const [analysisData, setAnalysisData] = useState<Record<string, any> | null>(null)
  const [logs, setLogs] = useState<LogEntry[]>([])
  const [isProcessingAll, setIsProcessingAll] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [uploadedAssets, setUploadedAssets] = useState<string[]>([])
  const [uploadStatus, setUploadStatus] = useState<string | null>(null)
  const abortRef = useRef(false)

  const addLog = useCallback((step: string, status: LogEntry['status'], message: string) => {
    setLogs(prev => [...prev, { step, timestamp: new Date().toLocaleTimeString(), status, message }])
  }, [])

  const updateStepStatus = useCallback((step: number, status: StepStatus) => {
    setStepStatuses(prev => ({ ...prev, [step]: status }))
  }, [])

  const parseAgentResult = (result: any): Record<string, any> => {
    if (!result) return {}
    if (result.success && result.response) {
      const r = result.response
      if (r.result && typeof r.result === 'object') return r.result
      if (r.message) return { message: r.message }
      return r
    }
    return {}
  }

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (!files || files.length === 0) return
    setUploadStatus('Uploading...')
    try {
      const res = await uploadFiles(Array.from(files))
      if (res.success && Array.isArray(res.asset_ids)) {
        setUploadedAssets(prev => [...prev, ...res.asset_ids])
        setUploadStatus(`${res.successful_uploads} file(s) uploaded successfully`)
      } else {
        setUploadStatus(res.error || 'Upload failed')
      }
    } catch {
      setUploadStatus('Upload failed')
    }
  }

  // ── Step Runners ──
  const runExtraction = useCallback(async (): Promise<Record<string, any> | null> => {
    if (!inputText.trim()) {
      setErrorMessage('Please enter TR application text or upload documents.')
      return null
    }
    setErrorMessage(null)
    updateStepStatus(0, 'processing')
    setCurrentStep(0)
    addLog('Document Extraction', 'processing', 'Sending application to extraction agent...')

    try {
      const opts = uploadedAssets.length > 0 ? { assets: uploadedAssets } : undefined
      const result = await callAIAgent(
        `Extract all data fields from this Trust Receipt application:\n\n${inputText}`,
        AGENT_IDS.extraction,
        opts
      )
      const data = parseAgentResult(result)
      if (result.success && Object.keys(data).length > 0) {
        setExtractionData(data)
        updateStepStatus(0, 'completed')
        addLog('Document Extraction', 'success', `Extracted ${Object.keys(data).length} fields successfully`)
        return data
      } else {
        updateStepStatus(0, 'error')
        addLog('Document Extraction', 'error', result.error || 'Extraction failed')
        setErrorMessage(result.error || 'Extraction failed')
        return null
      }
    } catch (err: any) {
      updateStepStatus(0, 'error')
      addLog('Document Extraction', 'error', err.message || 'Unexpected error')
      setErrorMessage(err.message || 'Unexpected error')
      return null
    }
  }, [inputText, uploadedAssets, addLog, updateStepStatus])

  const runRouting = useCallback(async (extData: Record<string, any>): Promise<Record<string, any> | null> => {
    updateStepStatus(1, 'processing')
    setCurrentStep(1)
    addLog('Smart Routing', 'processing', 'Analyzing risk and determining route...')

    try {
      const result = await callAIAgent(
        `Analyze this Trust Receipt application data and determine the processing route, risk assessment, and compliance checks:\n\n${JSON.stringify(extData, null, 2)}`,
        AGENT_IDS.routing
      )
      const data = parseAgentResult(result)
      if (result.success && Object.keys(data).length > 0) {
        setRoutingData(data)
        updateStepStatus(1, 'completed')
        addLog('Smart Routing', 'success', `Route: ${data.route_decision || 'Determined'} | Risk Score: ${data.risk_score || 'N/A'}`)
        return data
      } else {
        updateStepStatus(1, 'error')
        addLog('Smart Routing', 'error', result.error || 'Routing failed')
        return null
      }
    } catch (err: any) {
      updateStepStatus(1, 'error')
      addLog('Smart Routing', 'error', err.message || 'Unexpected error')
      return null
    }
  }, [addLog, updateStepStatus])

  const runPreparation = useCallback(async (
    extData: Record<string, any>, rtData: Record<string, any>
  ): Promise<Record<string, any> | null> => {
    updateStepStatus(2, 'processing')
    setCurrentStep(2)
    addLog('Document Preparation', 'processing', 'Generating TR documents...')

    try {
      const result = await callAIAgent(
        `Based on the following TR application data and routing decision, prepare all required documents (TR Agreement, Debit Advice, Supporting Documents Checklist, Risk Summary):\n\nExtraction Data:\n${JSON.stringify(extData, null, 2)}\n\nRouting Decision:\n${JSON.stringify(rtData, null, 2)}`,
        AGENT_IDS.preparation
      )
      const data = parseAgentResult(result)
      if (result.success && Object.keys(data).length > 0) {
        setDocumentData(data)
        updateStepStatus(2, 'completed')
        addLog('Document Preparation', 'success', `Documents prepared. Completeness: ${data.completeness_percentage || 'N/A'}`)
        return data
      } else {
        updateStepStatus(2, 'error')
        addLog('Document Preparation', 'error', result.error || 'Preparation failed')
        return null
      }
    } catch (err: any) {
      updateStepStatus(2, 'error')
      addLog('Document Preparation', 'error', err.message || 'Unexpected error')
      return null
    }
  }, [addLog, updateStepStatus])

  const runApproval = useCallback(async (
    extData: Record<string, any>, rtData: Record<string, any>, docData: Record<string, any>
  ): Promise<Record<string, any> | null> => {
    updateStepStatus(3, 'processing')
    setCurrentStep(3)
    addLog('Approval', 'processing', 'Reviewing TR package for approval...')

    try {
      const result = await callAIAgent(
        `Review the following complete TR package and provide an approval decision:\n\nExtraction Data:\n${JSON.stringify(extData, null, 2)}\n\nRouting Decision:\n${JSON.stringify(rtData, null, 2)}\n\nPrepared Documents:\n${JSON.stringify(docData, null, 2)}`,
        AGENT_IDS.approval
      )
      const data = parseAgentResult(result)
      if (result.success && Object.keys(data).length > 0) {
        setApprovalData(data)
        updateStepStatus(3, 'completed')
        addLog('Approval', 'success', `Decision: ${data.approval_decision || 'Made'} | Ref: ${data.approval_reference || 'N/A'}`)
        return data
      } else {
        updateStepStatus(3, 'error')
        addLog('Approval', 'error', result.error || 'Approval failed')
        return null
      }
    } catch (err: any) {
      updateStepStatus(3, 'error')
      addLog('Approval', 'error', err.message || 'Unexpected error')
      return null
    }
  }, [addLog, updateStepStatus])

  const runAnalysis = useCallback(async (
    extData: Record<string, any>, rtData: Record<string, any>,
    docData: Record<string, any>, appData: Record<string, any>
  ): Promise<Record<string, any> | null> => {
    updateStepStatus(4, 'processing')
    setCurrentStep(4)
    addLog('Analysis', 'processing', 'Generating analytical insights...')

    try {
      const result = await callAIAgent(
        `Analyze the complete Trust Receipt processing data and provide insights on processing efficiency, risk distribution, compliance metrics, and recommendations:\n\nExtraction:\n${JSON.stringify(extData, null, 2)}\n\nRouting:\n${JSON.stringify(rtData, null, 2)}\n\nDocuments:\n${JSON.stringify(docData, null, 2)}\n\nApproval:\n${JSON.stringify(appData, null, 2)}`,
        AGENT_IDS.analysis
      )
      const data = parseAgentResult(result)
      if (result.success && Object.keys(data).length > 0) {
        setAnalysisData(data)
        updateStepStatus(4, 'completed')
        addLog('Analysis', 'success', `Analysis complete. Efficiency: ${data.efficiency_score || 'N/A'}`)
        return data
      } else {
        updateStepStatus(4, 'error')
        addLog('Analysis', 'error', result.error || 'Analysis failed')
        return null
      }
    } catch (err: any) {
      updateStepStatus(4, 'error')
      addLog('Analysis', 'error', err.message || 'Unexpected error')
      return null
    }
  }, [addLog, updateStepStatus])

  // ── Full Pipeline ──
  const runFullPipeline = useCallback(async () => {
    abortRef.current = false
    setIsProcessingAll(true)
    setErrorMessage(null)
    addLog('Pipeline', 'info', 'Starting full TR processing pipeline...')

    const ext = await runExtraction()
    if (!ext || abortRef.current) { setIsProcessingAll(false); return }

    const rt = await runRouting(ext)
    if (!rt || abortRef.current) { setIsProcessingAll(false); return }

    const doc = await runPreparation(ext, rt)
    if (!doc || abortRef.current) { setIsProcessingAll(false); return }

    const app = await runApproval(ext, rt, doc)
    if (!app || abortRef.current) { setIsProcessingAll(false); return }

    await runAnalysis(ext, rt, doc, app)

    setIsProcessingAll(false)
    addLog('Pipeline', 'success', 'Full processing pipeline completed.')
  }, [runExtraction, runRouting, runPreparation, runApproval, runAnalysis, addLog])

  const handleReset = () => {
    abortRef.current = true
    setCurrentStep(0)
    setInputText('')
    setExtractionData(null)
    setRoutingData(null)
    setDocumentData(null)
    setApprovalData(null)
    setAnalysisData(null)
    setStepStatuses({ 0: 'idle', 1: 'idle', 2: 'idle', 3: 'idle', 4: 'idle' })
    setLogs([])
    setIsProcessingAll(false)
    setErrorMessage(null)
    setUploadedAssets([])
    setUploadStatus(null)
  }

  const isAnyProcessing = Object.values(stepStatuses).some(s => s === 'processing')
  const completedSteps = Object.values(stepStatuses).filter(s => s === 'completed').length

  // ── Render ──
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="bg-slate-900/80 border-b border-slate-800 sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="bg-blue-600 p-2 rounded-lg">
              <FiShield className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-white tracking-tight">Trad Finance</h1>
              <p className="text-xs text-slate-400">Trust Receipt Processing System</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {completedSteps > 0 && (
              <span className="text-xs text-slate-400 hidden sm:inline">
                {completedSteps}/5 steps completed
              </span>
            )}
            <button
              onClick={handleReset}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors"
            >
              <FiRefreshCw className="w-3.5 h-3.5" /> New TR
            </button>
          </div>
        </div>
      </header>

      {/* Pipeline Stepper */}
      <div className="bg-slate-900/50 border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between overflow-x-auto">
            {STEPS.map((step, i) => {
              const status = stepStatuses[i]
              const Icon = step.icon
              const isActive = currentStep === i
              return (
                <React.Fragment key={step.key}>
                  <button
                    onClick={() => setCurrentStep(i)}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2 rounded-lg transition-all shrink-0',
                      isActive ? 'bg-blue-600/20 border border-blue-500/40' : 'hover:bg-slate-800/60',
                      status === 'completed' ? 'opacity-100' : status === 'idle' ? 'opacity-60' : 'opacity-100'
                    )}
                  >
                    <div className={cn(
                      'w-8 h-8 rounded-full flex items-center justify-center shrink-0',
                      status === 'completed' ? 'bg-emerald-500/20 text-emerald-400' :
                      status === 'processing' ? 'bg-blue-500/20 text-blue-400' :
                      status === 'error' ? 'bg-red-500/20 text-red-400' :
                      'bg-slate-700/50 text-slate-500'
                    )}>
                      {status === 'processing' ? (
                        <Spinner className="w-4 h-4" />
                      ) : status === 'completed' ? (
                        <FiCheckCircle className="w-4 h-4" />
                      ) : status === 'error' ? (
                        <FiXCircle className="w-4 h-4" />
                      ) : (
                        <Icon className="w-4 h-4" />
                      )}
                    </div>
                    <div className="text-left hidden sm:block">
                      <p className={cn(
                        'text-xs font-medium',
                        isActive ? 'text-blue-300' : 'text-slate-300'
                      )}>{step.name}</p>
                      <p className="text-[10px] text-slate-500 capitalize">{status}</p>
                    </div>
                  </button>
                  {i < STEPS.length - 1 && (
                    <FiChevronRight className={cn(
                      'w-4 h-4 shrink-0 mx-1',
                      stepStatuses[i] === 'completed' ? 'text-emerald-500' : 'text-slate-700'
                    )} />
                  )}
                </React.Fragment>
              )
            })}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* Error Banner */}
        {errorMessage && (
          <div className="mb-4 bg-red-500/10 border border-red-500/30 rounded-lg px-4 py-3 flex items-start gap-3">
            <FiAlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm text-red-300">{errorMessage}</p>
            </div>
            <button onClick={() => setErrorMessage(null)} className="ml-auto text-red-400 hover:text-red-300">
              <FiXCircle className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Main Panel */}
          <div className="lg:col-span-3 space-y-6">
            {/* ── Step 0: Document Extraction ── */}
            {currentStep === 0 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <FiFileText className="w-5 h-5 text-blue-400" />
                    Document Extraction
                  </h2>
                  <div className="flex gap-2">
                    <button
                      onClick={() => runExtraction().then(ext => {
                        if (ext && !isProcessingAll) { setCurrentStep(1) }
                      })}
                      disabled={isAnyProcessing || !inputText.trim()}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg transition-colors font-medium"
                    >
                      <FiPlay className="w-3.5 h-3.5" /> Extract Data
                    </button>
                    <button
                      onClick={runFullPipeline}
                      disabled={isAnyProcessing || !inputText.trim()}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg transition-colors font-medium"
                    >
                      <FiArrowRight className="w-3.5 h-3.5" /> Process All Steps
                    </button>
                  </div>
                </div>

                {/* Input Area */}
                <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-4 space-y-4">
                  <label className="text-sm font-medium text-slate-300 block">
                    TR Application Document
                  </label>
                  <textarea
                    value={inputText}
                    onChange={(e) => setInputText(e.target.value)}
                    placeholder={PLACEHOLDER_TEXT}
                    className="w-full h-64 bg-slate-800/80 border border-slate-700 rounded-lg p-3 text-sm text-slate-200 placeholder:text-slate-600 resize-y focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/30"
                  />

                  {/* File Upload */}
                  <div className="border border-dashed border-slate-700 rounded-lg p-4 text-center hover:border-slate-600 transition-colors">
                    <FiUpload className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                    <p className="text-xs text-slate-400 mb-2">Upload supporting documents (optional)</p>
                    <label className="cursor-pointer inline-flex items-center gap-1.5 px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors">
                      <FiUpload className="w-3 h-3" /> Choose Files
                      <input type="file" multiple className="hidden" onChange={handleFileUpload} accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg" />
                    </label>
                    {uploadStatus && (
                      <p className="text-xs text-slate-400 mt-2">{uploadStatus}</p>
                    )}
                    {uploadedAssets.length > 0 && (
                      <p className="text-xs text-emerald-400 mt-1">{uploadedAssets.length} file(s) ready</p>
                    )}
                  </div>

                  <button
                    onClick={() => setInputText(PLACEHOLDER_TEXT)}
                    className="text-xs text-blue-400 hover:text-blue-300 transition-colors"
                  >
                    Load sample application
                  </button>
                </div>

                {/* Extraction Results */}
                {extractionData && stepStatuses[0] === 'completed' && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-slate-300 flex items-center gap-2">
                      <FiCheckCircle className="w-4 h-4 text-emerald-400" /> Extracted Data
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                      <DataCard title="Applicant Information" icon={FiUser}>
                        <DataRow label="Company Name" value={extractionData.applicant_name} />
                        <DataRow label="Registration No." value={extractionData.applicant_registration} />
                        <DataRow label="Address" value={extractionData.applicant_address} />
                        <DataRow label="Contact Person" value={extractionData.contact_person} />
                      </DataCard>
                      <DataCard title="LC Details" icon={FiHash}>
                        <DataRow label="LC Reference" value={extractionData.lc_reference} />
                        <DataRow label="Issuing Bank" value={extractionData.issuing_bank} />
                        <DataRow label="LC Amount" value={extractionData.lc_amount} />
                        <DataRow label="LC Currency" value={extractionData.lc_currency} />
                      </DataCard>
                      <DataCard title="Goods Information" icon={FiPackage}>
                        <DataRow label="Description" value={extractionData.goods_description} />
                        <DataRow label="Commodity Type" value={extractionData.commodity_type} />
                        <DataRow label="Quantity" value={extractionData.quantity} />
                        <DataRow label="Unit Price" value={extractionData.unit_price} />
                        <DataRow label="Total Value" value={extractionData.total_value} />
                        <DataRow label="HS Code" value={extractionData.hs_code} />
                      </DataCard>
                      <DataCard title="Tenor & Amount" icon={FiDollarSign}>
                        <DataRow label="TR Tenor" value={extractionData.tr_tenor_days ? `${extractionData.tr_tenor_days} days` : undefined} />
                        <DataRow label="Maturity Date" value={extractionData.maturity_date} />
                        <DataRow label="TR Amount" value={extractionData.tr_amount} />
                        <DataRow label="TR Currency" value={extractionData.tr_currency} />
                      </DataCard>
                      <DataCard title="Shipping Details" icon={FiAnchor}>
                        <DataRow label="Bill of Lading" value={extractionData.bill_of_lading} />
                        <DataRow label="Vessel" value={extractionData.vessel_name} />
                        <DataRow label="Port of Loading" value={extractionData.port_of_loading} />
                        <DataRow label="Port of Discharge" value={extractionData.port_of_discharge} />
                        <DataRow label="Shipment Date" value={extractionData.shipment_date} />
                      </DataCard>
                      <DataCard title="Validation" icon={FiInfo}>
                        <DataRow label="Confidence" value={extractionData.confidence_score} />
                        <DataRow label="Missing Fields" value={extractionData.missing_fields} />
                        <DataRow label="Notes" value={extractionData.validation_notes} />
                        <DataRow label="Invoice" value={extractionData.invoice_number} />
                        <DataRow label="Insurance" value={extractionData.insurance_reference} />
                        <DataRow label="Account" value={extractionData.account_number} />
                        <DataRow label="Branch" value={extractionData.branch_code} />
                      </DataCard>
                    </div>
                  </div>
                )}

                {stepStatuses[0] === 'processing' && (
                  <div className="bg-slate-900/60 border border-blue-500/20 rounded-lg p-8 text-center">
                    <Spinner className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Extracting data from TR application...</p>
                    <p className="text-xs text-slate-500 mt-1">This may take a moment</p>
                  </div>
                )}
              </div>
            )}

            {/* ── Step 1: Smart Routing ── */}
            {currentStep === 1 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <FiNavigation className="w-5 h-5 text-blue-400" />
                    Smart Routing & Risk Assessment
                  </h2>
                  {extractionData && stepStatuses[1] === 'idle' && (
                    <button
                      onClick={() => runRouting(extractionData).then(rt => {
                        if (rt && !isProcessingAll) setCurrentStep(2)
                      })}
                      disabled={isAnyProcessing}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg transition-colors font-medium"
                    >
                      <FiPlay className="w-3.5 h-3.5" /> Run Routing
                    </button>
                  )}
                </div>

                {stepStatuses[1] === 'processing' && (
                  <div className="bg-slate-900/60 border border-blue-500/20 rounded-lg p-8 text-center">
                    <Spinner className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Analyzing risk and determining route...</p>
                  </div>
                )}

                {!extractionData && stepStatuses[1] === 'idle' && (
                  <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-8 text-center">
                    <FiAlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Complete Document Extraction first</p>
                  </div>
                )}

                {routingData && stepStatuses[1] === 'completed' && (
                  <div className="space-y-4">
                    {/* Route Decision + Risk Score */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <DataCard title="Route Decision" icon={FiNavigation} className="md:col-span-2">
                        <div className="flex items-center gap-4 flex-wrap">
                          <StatusBadge status="route" label={routingData.route_decision} />
                          <div>
                            <p className="text-xs text-slate-400">Risk Level</p>
                            <StatusBadge status="risk" label={routingData.risk_level} />
                          </div>
                          <div>
                            <p className="text-xs text-slate-400">Est. Processing Time</p>
                            <p className="text-sm text-slate-200 mt-0.5">{routingData.estimated_processing_time || 'N/A'}</p>
                          </div>
                        </div>
                        <div className="mt-3 pt-3 border-t border-slate-700/40">
                          <p className="text-xs text-slate-400 mb-1">Justification</p>
                          <p className="text-xs text-slate-300">{routingData.justification || 'N/A'}</p>
                        </div>
                      </DataCard>
                      <DataCard title="Risk Score" icon={FiTarget}>
                        <div className="flex justify-center py-2">
                          <RiskMeter score={parseInt(routingData.risk_score) || 0} />
                        </div>
                      </DataCard>
                    </div>

                    {/* Compliance Checks */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DataCard title="Compliance Checks" icon={FiShield}>
                        <ComplianceRow label="AML Check" value={routingData.aml_check} />
                        <ComplianceRow label="KYC Status" value={routingData.kyc_status} />
                        <ComplianceRow label="Sanctions Screening" value={routingData.sanctions_screening} />
                        <ComplianceRow label="TBML Indicators" value={routingData.tbml_indicators} />
                        <ComplianceRow label="Dual-Use Screening" value={routingData.dual_use_screening} />
                      </DataCard>
                      <DataCard title="Risk Factors" icon={FiAlertTriangle}>
                        <ComplianceRow label="Country Risk" value={routingData.country_risk} />
                        <ComplianceRow label="Commodity Risk" value={routingData.commodity_risk} />
                        <ComplianceRow label="Amount Threshold" value={routingData.amount_threshold_check} />
                        <ComplianceRow label="Tenor Risk" value={routingData.tenor_risk} />
                        <div className="mt-3 pt-2 border-t border-slate-700/40">
                          <p className="text-xs text-slate-400 mb-1">Risk Factors</p>
                          <p className="text-xs text-slate-300">{routingData.risk_factors || 'N/A'}</p>
                        </div>
                      </DataCard>
                    </div>

                    {/* Summary */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DataCard title="Compliance Summary" icon={FiInfo}>
                        <p className="text-xs text-slate-300">{routingData.compliance_summary || 'N/A'}</p>
                      </DataCard>
                      <DataCard title="Recommendations" icon={FiTrendingUp}>
                        <p className="text-xs text-slate-300">{routingData.recommendations || 'N/A'}</p>
                        {routingData.additional_actions_required && routingData.additional_actions_required !== 'None' && (
                          <div className="mt-2 pt-2 border-t border-slate-700/40">
                            <p className="text-xs text-amber-400">Actions Required: {routingData.additional_actions_required}</p>
                          </div>
                        )}
                      </DataCard>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ── Step 2: Document Preparation ── */}
            {currentStep === 2 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <FiFile className="w-5 h-5 text-blue-400" />
                    Document Preparation
                  </h2>
                  {extractionData && routingData && stepStatuses[2] === 'idle' && (
                    <button
                      onClick={() => runPreparation(extractionData, routingData).then(doc => {
                        if (doc && !isProcessingAll) setCurrentStep(3)
                      })}
                      disabled={isAnyProcessing}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg transition-colors font-medium"
                    >
                      <FiPlay className="w-3.5 h-3.5" /> Prepare Documents
                    </button>
                  )}
                </div>

                {stepStatuses[2] === 'processing' && (
                  <div className="bg-slate-900/60 border border-blue-500/20 rounded-lg p-8 text-center">
                    <Spinner className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Generating TR documents...</p>
                  </div>
                )}

                {(!extractionData || !routingData) && stepStatuses[2] === 'idle' && (
                  <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-8 text-center">
                    <FiAlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Complete previous steps first</p>
                  </div>
                )}

                {documentData && stepStatuses[2] === 'completed' && (
                  <div className="space-y-4">
                    {/* Status Overview */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <DataCard title="Document Package Status" icon={FiFile}>
                        <div className="space-y-3">
                          <DataRow label="Agreement No." value={documentData.tr_agreement_number} />
                          <DataRow label="Ready for Approval" value={documentData.ready_for_approval} />
                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="text-slate-400">Completeness</span>
                              <span className="text-slate-200">{documentData.completeness_percentage || '0%'}</span>
                            </div>
                            <ProgressBar value={parseInt(documentData.completeness_percentage) || 0} />
                          </div>
                        </div>
                      </DataCard>
                      <DataCard title="Financial Details" icon={FiDollarSign}>
                        <DataRow label="Debit Amount" value={documentData.debit_amount} />
                        <DataRow label="Currency" value={documentData.debit_currency} />
                        <DataRow label="Value Date" value={documentData.value_date} />
                        <DataRow label="Fees & Charges" value={documentData.fees_and_charges} />
                        <DataRow label="Maturity" value={documentData.maturity_date} />
                      </DataCard>
                      <DataCard title="Risk & Conditions" icon={FiShield}>
                        <p className="text-xs text-slate-300 mb-2">{documentData.risk_summary || 'N/A'}</p>
                        <DataRow label="Conditions" value={documentData.approval_conditions} />
                        <DataRow label="Repayment Terms" value={documentData.repayment_terms} />
                      </DataCard>
                    </div>

                    {/* TR Agreement */}
                    <DataCard title="TR Agreement" icon={FiFileText}>
                      <div className="bg-slate-900/80 border border-slate-700/40 rounded p-3 max-h-64 overflow-y-auto">
                        <pre className="text-xs text-slate-300 whitespace-pre-wrap font-mono">{documentData.tr_agreement_text || 'No agreement text generated.'}</pre>
                      </div>
                    </DataCard>

                    {/* Debit Advice */}
                    <DataCard title="Debit Advice" icon={FiDollarSign}>
                      <div className="bg-slate-900/80 border border-slate-700/40 rounded p-3 max-h-48 overflow-y-auto">
                        <pre className="text-xs text-slate-300 whitespace-pre-wrap font-mono">{documentData.debit_advice_text || 'No debit advice generated.'}</pre>
                      </div>
                    </DataCard>

                    {/* Checklists */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DataCard title="Documents Present" icon={FiCheckCircle}>
                        <p className="text-xs text-emerald-300">{documentData.documents_present || 'N/A'}</p>
                      </DataCard>
                      <DataCard title="Documents Missing" icon={FiXCircle}>
                        <p className="text-xs text-red-300">{documentData.documents_missing || 'None'}</p>
                      </DataCard>
                    </div>

                    {documentData.special_clauses && documentData.special_clauses !== 'None' && (
                      <DataCard title="Special Clauses" icon={FiInfo}>
                        <p className="text-xs text-slate-300">{documentData.special_clauses}</p>
                      </DataCard>
                    )}

                    {documentData.outstanding_items && documentData.outstanding_items !== 'None' && (
                      <DataCard title="Outstanding Items" icon={FiAlertTriangle}>
                        <p className="text-xs text-amber-300">{documentData.outstanding_items}</p>
                      </DataCard>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Step 3: Approval ── */}
            {currentStep === 3 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <FiCheckCircle className="w-5 h-5 text-blue-400" />
                    Approval Decision
                  </h2>
                  {extractionData && routingData && documentData && stepStatuses[3] === 'idle' && (
                    <button
                      onClick={() => runApproval(extractionData, routingData, documentData).then(app => {
                        if (app && !isProcessingAll) setCurrentStep(4)
                      })}
                      disabled={isAnyProcessing}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg transition-colors font-medium"
                    >
                      <FiPlay className="w-3.5 h-3.5" /> Run Approval
                    </button>
                  )}
                </div>

                {stepStatuses[3] === 'processing' && (
                  <div className="bg-slate-900/60 border border-blue-500/20 rounded-lg p-8 text-center">
                    <Spinner className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Reviewing TR package for approval...</p>
                  </div>
                )}

                {(!extractionData || !routingData || !documentData) && stepStatuses[3] === 'idle' && (
                  <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-8 text-center">
                    <FiAlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Complete previous steps first</p>
                  </div>
                )}

                {approvalData && stepStatuses[3] === 'completed' && (
                  <div className="space-y-4">
                    {/* Decision Header */}
                    <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-6 text-center">
                      <p className="text-xs text-slate-400 mb-2">APPROVAL DECISION</p>
                      <div className="flex justify-center mb-3">
                        <StatusBadge status="approval" label={approvalData.approval_decision} />
                      </div>
                      <p className="text-xs text-slate-400">Reference: <span className="text-slate-200">{approvalData.approval_reference || 'N/A'}</span></p>
                      <div className="flex justify-center gap-6 mt-3">
                        <div>
                          <p className="text-xs text-slate-500">Approval Date</p>
                          <p className="text-xs text-slate-300">{approvalData.approval_date || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">Expiry Date</p>
                          <p className="text-xs text-slate-300">{approvalData.expiry_date || 'N/A'}</p>
                        </div>
                        <div>
                          <p className="text-xs text-slate-500">Authority Level</p>
                          <p className="text-xs text-slate-300">{approvalData.authority_level || 'N/A'}</p>
                        </div>
                      </div>
                    </div>

                    {/* Justification */}
                    <DataCard title="Decision Justification" icon={FiInfo}>
                      <p className="text-xs text-slate-300">{approvalData.decision_justification || 'N/A'}</p>
                    </DataCard>

                    {/* Assessment Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DataCard title="Package Review" icon={FiFile}>
                        <DataRow label="Package Completeness" value={approvalData.package_completeness} />
                        <DataRow label="Document Consistency" value={approvalData.document_consistency} />
                        <DataRow label="Risk Accepted" value={approvalData.risk_accepted} />
                      </DataCard>
                      <DataCard title="Credit Assessment" icon={FiDollarSign}>
                        <DataRow label="Credit Limit Check" value={approvalData.credit_limit_check} />
                        <DataRow label="Exposure Assessment" value={approvalData.exposure_assessment} />
                        <DataRow label="Collateral Adequacy" value={approvalData.collateral_adequacy} />
                      </DataCard>
                    </div>

                    {/* Conditions & Next Steps */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {approvalData.conditions && approvalData.conditions !== 'None' && (
                        <DataCard title="Conditions" icon={FiAlertTriangle}>
                          <p className="text-xs text-amber-300">{approvalData.conditions}</p>
                        </DataCard>
                      )}
                      <DataCard title="Next Steps" icon={FiArrowRight}>
                        <p className="text-xs text-slate-300">{approvalData.next_steps || 'N/A'}</p>
                      </DataCard>
                    </div>

                    {/* Reviewer Notes */}
                    {approvalData.reviewer_notes && (
                      <DataCard title="Reviewer Notes" icon={FiUser}>
                        <p className="text-xs text-slate-300">{approvalData.reviewer_notes}</p>
                      </DataCard>
                    )}

                    {approvalData.escalation_reason && approvalData.escalation_reason !== 'N/A' && approvalData.escalation_reason !== 'None' && (
                      <DataCard title="Escalation Reason" icon={FiAlertTriangle}>
                        <p className="text-xs text-red-300">{approvalData.escalation_reason}</p>
                      </DataCard>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* ── Step 4: Analysis ── */}
            {currentStep === 4 && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-semibold flex items-center gap-2">
                    <FiBarChart2 className="w-5 h-5 text-blue-400" />
                    Processing Analysis & Insights
                  </h2>
                  {extractionData && routingData && documentData && approvalData && stepStatuses[4] === 'idle' && (
                    <button
                      onClick={() => runAnalysis(extractionData, routingData, documentData, approvalData)}
                      disabled={isAnyProcessing}
                      className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-700 disabled:bg-slate-700 disabled:text-slate-500 rounded-lg transition-colors font-medium"
                    >
                      <FiPlay className="w-3.5 h-3.5" /> Run Analysis
                    </button>
                  )}
                </div>

                {stepStatuses[4] === 'processing' && (
                  <div className="bg-slate-900/60 border border-blue-500/20 rounded-lg p-8 text-center">
                    <Spinner className="w-8 h-8 text-blue-400 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Generating analytical insights...</p>
                  </div>
                )}

                {(!extractionData || !routingData || !documentData || !approvalData) && stepStatuses[4] === 'idle' && (
                  <div className="bg-slate-900/60 border border-slate-800 rounded-lg p-8 text-center">
                    <FiAlertTriangle className="w-8 h-8 text-amber-500 mx-auto mb-3" />
                    <p className="text-sm text-slate-300">Complete previous steps first</p>
                  </div>
                )}

                {analysisData && stepStatuses[4] === 'completed' && (
                  <div className="space-y-4">
                    {/* Key Insights */}
                    <DataCard title="Key Insights" icon={FiTrendingUp}>
                      <p className="text-sm text-slate-200">{analysisData.key_insights || 'N/A'}</p>
                    </DataCard>

                    {/* Processing Metrics */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <DataCard title="Processing Efficiency" icon={FiActivity}>
                        <DataRow label="Total Processing Time" value={analysisData.processing_time_total} />
                        <DataRow label="Efficiency Score" value={analysisData.efficiency_score} />
                        <DataRow label="Bottleneck" value={analysisData.bottleneck_identified} />
                      </DataCard>
                      <DataCard title="Compliance Metrics" icon={FiShield}>
                        <DataRow label="Pass Rate" value={analysisData.compliance_pass_rate} />
                        <DataRow label="Common Issues" value={analysisData.common_compliance_issues} />
                      </DataCard>
                      <DataCard title="Portfolio" icon={FiDollarSign}>
                        <DataRow label="Total TR Exposure" value={analysisData.total_tr_exposure} />
                        <DataRow label="Currency Distribution" value={analysisData.currency_distribution} />
                        <DataRow label="Maturity Profile" value={analysisData.maturity_profile} />
                      </DataCard>
                    </div>

                    {/* Risk Analysis */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <DataCard title="Risk Distribution" icon={FiTarget}>
                        <DataRow label="Risk Distribution" value={analysisData.risk_distribution} />
                        <DataRow label="Country Risk" value={analysisData.country_risk_analysis} />
                        <DataRow label="Commodity Risk" value={analysisData.commodity_risk_analysis} />
                        <DataRow label="Tenor Distribution" value={analysisData.tenor_distribution} />
                        <DataRow label="Amount Distribution" value={analysisData.amount_distribution} />
                      </DataCard>
                      <DataCard title="Geographic Distribution" icon={FiMapPin}>
                        <p className="text-xs text-slate-300">{analysisData.geographic_distribution || 'N/A'}</p>
                      </DataCard>
                    </div>

                    {/* Time Breakdown */}
                    <DataCard title="Processing Time Breakdown" icon={FiClock}>
                      <p className="text-xs text-slate-300">{analysisData.processing_time_breakdown || 'N/A'}</p>
                    </DataCard>

                    {/* Trend Analysis */}
                    <DataCard title="Trend Analysis" icon={FiTrendingUp}>
                      <p className="text-xs text-slate-300">{analysisData.trend_analysis || 'N/A'}</p>
                    </DataCard>

                    {/* Recommendations */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <DataCard title="Process Improvements" icon={FiActivity}>
                        <p className="text-xs text-slate-300">{analysisData.process_improvement_suggestions || 'N/A'}</p>
                      </DataCard>
                      <DataCard title="Risk Mitigation" icon={FiShield}>
                        <p className="text-xs text-slate-300">{analysisData.risk_mitigation_recommendations || 'N/A'}</p>
                      </DataCard>
                      <DataCard title="Operational" icon={FiTarget}>
                        <p className="text-xs text-slate-300">{analysisData.operational_recommendations || 'N/A'}</p>
                      </DataCard>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── Side Panel: Processing Log ── */}
          <div className="lg:col-span-1">
            <div className="bg-slate-900/60 border border-slate-800 rounded-lg sticky top-24">
              <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2">
                <FiClock className="w-4 h-4 text-slate-400" />
                <h3 className="text-sm font-semibold text-slate-300">Processing Log</h3>
                <span className="ml-auto text-xs text-slate-500">{logs.length}</span>
              </div>
              <div className="max-h-[calc(100vh-12rem)] overflow-y-auto p-3 space-y-2">
                {logs.length === 0 && (
                  <p className="text-xs text-slate-600 text-center py-4">No activity yet</p>
                )}
                {logs.map((log, i) => (
                  <div key={i} className={cn(
                    'p-2 rounded border text-xs',
                    log.status === 'success' ? 'bg-emerald-500/5 border-emerald-500/20' :
                    log.status === 'error' ? 'bg-red-500/5 border-red-500/20' :
                    log.status === 'processing' ? 'bg-blue-500/5 border-blue-500/20' :
                    'bg-slate-800/50 border-slate-700/30'
                  )}>
                    <div className="flex items-center gap-1.5 mb-0.5">
                      {log.status === 'success' && <FiCheckCircle className="w-3 h-3 text-emerald-400 shrink-0" />}
                      {log.status === 'error' && <FiXCircle className="w-3 h-3 text-red-400 shrink-0" />}
                      {log.status === 'processing' && <Spinner className="w-3 h-3 text-blue-400 shrink-0" />}
                      {log.status === 'info' && <FiInfo className="w-3 h-3 text-slate-400 shrink-0" />}
                      <span className="font-medium text-slate-300 truncate">{log.step}</span>
                      <span className="ml-auto text-slate-600 shrink-0">{log.timestamp}</span>
                    </div>
                    <p className="text-slate-400 pl-4">{log.message}</p>
                  </div>
                ))}
              </div>

              {/* Quick Stats */}
              {completedSteps > 0 && (
                <div className="px-4 py-3 border-t border-slate-800">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase">Completed</p>
                      <p className="text-lg font-bold text-emerald-400">{completedSteps}/5</p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500 uppercase">Status</p>
                      <p className={cn(
                        'text-sm font-semibold',
                        isAnyProcessing ? 'text-blue-400' :
                        completedSteps === 5 ? 'text-emerald-400' : 'text-slate-400'
                      )}>
                        {isAnyProcessing ? 'Processing' : completedSteps === 5 ? 'Complete' : 'Ready'}
                      </p>
                    </div>
                  </div>
                  {completedSteps === 5 && (
                    <div className="mt-3 pt-2 border-t border-slate-700/40">
                      <div className="flex items-center gap-2">
                        <FiCheckCircle className="w-4 h-4 text-emerald-400" />
                        <p className="text-xs text-emerald-300 font-medium">TR Processing Complete</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
