import { useEffect, useRef, useState } from "react";
import { Badge, Button, Card } from "../../components/ui/UI.jsx";
import {
  createCustomerTransaction,
  getCustomer,
  listCustomerTransactions,
  listCustomers,
} from "../customers/customerApi.js";
import { parseTransactionTranscript } from "./transactionParser.js";

const languages = [
  { value: "ta-IN", label: "Tamil", nativeLabel: "தமிழ்" },
  { value: "en-IN", label: "English", nativeLabel: "English" },
  { value: "tanglish", label: "Tanglish", nativeLabel: "English · best-effort" },
];

const emptyDraft = { customerName: "", customerId: "", amount: "", type: "", notes: "" };

function getRecognitionConstructor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

function recognitionErrorMessage(code) {
  const messages = {
    "not-allowed": "Microphone permission was denied. Allow microphone access in your browser, or type the transcript below.",
    "service-not-allowed": "The browser speech service is not allowed. You can still enter the transcript manually.",
    "no-speech": "No speech was detected. Try again in a quieter place, or type the transcript below.",
    "audio-capture": "No microphone input is available. Check your device, or type the transcript below.",
    network: "The browser speech service could not connect. Check your connection, or type the transcript below.",
    "language-not-supported": "This browser does not support the selected recognition language. Choose another language or type below.",
    "bad-grammar": "The browser could not interpret that speech session. Try again or type the transcript below.",
  };
  return messages[code] || `Speech recognition stopped with an error (${code || "unknown"}). You can type the transcript below.`;
}

function formatCurrency(value) {
  const amount = Number(value);
  return Number.isFinite(amount)
    ? new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 }).format(amount)
    : "—";
}

function getValidationErrors(draft) {
  const errors = {};
  if (!draft.customerName.trim()) errors.customerName = "Enter the customer name.";
  if (!/^\d+(?:\.\d{1,2})?$/.test(draft.amount.trim()) || !amountIsPositive(draft.amount)) {
    errors.amount = "Enter an amount greater than zero with no more than two decimal places.";
  }
  if (draft.type !== "credit" && draft.type !== "payment") errors.type = "Choose credit or payment.";
  return errors;
}

function amountIsPositive(value) {
  const amount = String(value || "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(amount)) return false;
  const [whole, fraction = ""] = amount.split(".");
  return BigInt(whole) > 0n || BigInt((fraction + "00").slice(0, 2)) > 0n;
}

function normalizeCustomerName(value) {
  return String(value || "").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function statusCopy(status) {
  if (status === "listening") return "Listening now";
  if (status === "starting") return "Starting microphone…";
  if (status === "stopping") return "Stopping microphone…";
  if (status === "unavailable") return "Speech recognition unavailable";
  return status;
}

export default function VoicePage() {
  const [language, setLanguage] = useState("tanglish");
  const [transcript, setTranscript] = useState("");
  const [draft, setDraft] = useState(emptyDraft);
  const [recognitionAvailable, setRecognitionAvailable] = useState(() => Boolean(getRecognitionConstructor()));
  const [recognitionState, setRecognitionState] = useState(() => (
    getRecognitionConstructor() ? "ready" : "unavailable"
  ));
  const [statusMessage, setStatusMessage] = useState(() => (
    getRecognitionConstructor()
      ? "Ready when you are. You can also type a transcript below."
      : "This browser does not offer speech recognition. You can still type a transcript below."
  ));
  const [errorMessage, setErrorMessage] = useState("");
  const [reviewStage, setReviewStage] = useState("edit");
  const [validationErrors, setValidationErrors] = useState({});
  const [validationMessage, setValidationMessage] = useState("");
  const [lookupState, setLookupState] = useState("idle");
  const [lookupCandidates, setLookupCandidates] = useState([]);
  const [lookupError, setLookupError] = useState("");
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [submissionMessage, setSubmissionMessage] = useState("");
  const [refreshError, setRefreshError] = useState("");
  const [savedCustomer, setSavedCustomer] = useState(null);
  const [savedTransactions, setSavedTransactions] = useState([]);
  const recognitionRef = useRef(null);
  const recognitionLiveRef = useRef(false);
  const captureBaseRef = useRef("");
  const speechDetectedRef = useRef(false);
  const terminalMessageRef = useRef("");
  const customerInputRef = useRef(null);
  const amountInputRef = useRef(null);
  const typeInputRef = useRef(null);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef(null);

  const resetReview = () => {
    setReviewStage("edit");
    setValidationErrors({});
    setValidationMessage("");
    setSubmissionError("");
    setSubmissionMessage("");
    setRefreshError("");
    setSavedCustomer(null);
    setSavedTransactions([]);
    idempotencyKeyRef.current = null;
  };

  const clearCustomerMatch = () => {
    setLookupState("idle");
    setLookupCandidates([]);
    setLookupError("");
    setSelectedCustomer(null);
  };

  const stopRecognition = (message = "Recording stopped. Review or edit the transcript.") => {
    const recognition = recognitionRef.current;
    if (!recognition) return;
    terminalMessageRef.current = message;
    recognitionLiveRef.current = false;
    setRecognitionState("stopping");
    setStatusMessage(message);
    try {
      recognition.stop();
    } catch (error) {
      setErrorMessage(`Could not stop speech recognition: ${error.message || "unknown error"}`);
    }
  };

  useEffect(() => {
    const Recognition = getRecognitionConstructor();
    setRecognitionAvailable(Boolean(Recognition));
    if (!Recognition) {
      setRecognitionState("unavailable");
      setStatusMessage("This browser does not offer speech recognition. You can still type a transcript below.");
    }

    return () => {
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onstart = null;
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        try {
          recognition.abort();
        } catch {
          // The browser may already have ended the recognition session.
        }
        recognitionRef.current = null;
        recognitionLiveRef.current = false;
      }
    };
  }, []);

  const startRecognition = () => {
    const Recognition = getRecognitionConstructor();
    if (!Recognition) {
      setRecognitionAvailable(false);
      setRecognitionState("unavailable");
      setStatusMessage("Speech recognition is unavailable in this browser. You can still type a transcript below.");
      return;
    }

    setErrorMessage("");
    resetReview();
    captureBaseRef.current = transcript.trim();
    speechDetectedRef.current = false;
    terminalMessageRef.current = "";

    let recognition;
    try {
      recognition = new Recognition();
      recognition.lang = language === "ta-IN" ? "ta-IN" : "en-IN";
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;
      setRecognitionState("starting");
      setStatusMessage("Requesting microphone access…");

      recognition.onstart = () => {
        recognitionLiveRef.current = true;
        setRecognitionState("listening");
        setStatusMessage("Listening. Speak a customer name, credit or payment, and amount.");
      };

      recognition.onresult = (event) => {
        let recognizedText = "";
        for (let index = 0; index < event.results.length; index += 1) {
          recognizedText += `${event.results[index][0].transcript} `;
        }
        const speech = recognizedText.trim();
        if (speech) {
          speechDetectedRef.current = true;
          const combined = [captureBaseRef.current, speech].filter(Boolean).join(" ");
          setTranscript(combined);
          setDraft(parseTransactionTranscript(combined));
          clearCustomerMatch();
          resetReview();
        }
      };

      recognition.onerror = (event) => {
        const message = recognitionErrorMessage(event.error);
        terminalMessageRef.current = message;
        recognitionLiveRef.current = false;
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        setRecognitionState("ready");
        setErrorMessage(message);
        setStatusMessage(message);
      };

      recognition.onend = () => {
        if (recognitionRef.current === recognition) recognitionRef.current = null;
        recognitionLiveRef.current = false;
        setRecognitionState("ready");
        if (terminalMessageRef.current) {
          setStatusMessage(terminalMessageRef.current);
        } else if (speechDetectedRef.current) {
          setStatusMessage("Speech captured. Review and edit the transcript before continuing.");
        } else {
          const message = "No speech was detected. Try again or type the transcript below.";
          setStatusMessage(message);
          setErrorMessage(message);
        }
      };

      recognition.start();
    } catch (error) {
      recognitionRef.current = null;
      recognitionLiveRef.current = false;
      const message = `Could not start speech recognition: ${error.message || "browser error"}. You can type the transcript below.`;
      setRecognitionState("ready");
      setStatusMessage(message);
      setErrorMessage(message);
    }
  };

  const handleLanguageChange = (nextLanguage) => {
    if (nextLanguage === language) return;
    if (recognitionRef.current) {
      stopRecognition("Language changed. Start a new recording to use the selected language.");
    }
    setLanguage(nextLanguage);
    resetReview();
    setErrorMessage("");
  };

  const handleTranscriptChange = (event) => {
    const value = event.target.value;
    if (recognitionRef.current) {
      stopRecognition("Recording stopped because the transcript was edited.");
    }
    setTranscript(value);
    setDraft(parseTransactionTranscript(value));
    clearCustomerMatch();
    setErrorMessage("");
    resetReview();
  };

  const updateDraft = (field, value) => {
    setDraft((current) => ({
      ...current,
      [field]: value,
      ...(field === "customerName" ? { customerId: "" } : {}),
    }));
    if (field === "customerName") clearCustomerMatch();
    setErrorMessage("");
    resetReview();
  };

  const selectCustomerForReview = (customer) => {
    setSelectedCustomer(customer);
    setDraft((current) => ({
      ...current,
      customerId: String(customer.id),
      customerName: customer.name,
    }));
    setLookupCandidates([]);
    setLookupError("");
    setLookupState("selected");
    setSubmissionError("");
    setReviewStage("review");
  };

  const beginReview = async () => {
    const errors = getValidationErrors(draft);
    setValidationErrors(errors);
    if (Object.keys(errors).length) {
      setValidationMessage("Complete the highlighted details before reviewing this draft.");
      if (errors.customerName) customerInputRef.current?.focus();
      else if (errors.amount) amountInputRef.current?.focus();
      else typeInputRef.current?.focus();
      return;
    }
    setValidationMessage("");
    setLookupError("");
    setSubmissionError("");
    if (selectedCustomer && String(selectedCustomer.id) === String(draft.customerId)) {
      setReviewStage("review");
      return;
    }

    setLookupState("loading");
    setLookupCandidates([]);
    try {
      const response = await listCustomers({ search: draft.customerName.trim() });
      const matches = response.customers || [];
      const normalizedQuery = normalizeCustomerName(draft.customerName);
      const exactMatches = matches.filter((customer) => normalizeCustomerName(customer.name) === normalizedQuery);
      if (exactMatches.length === 1) {
        selectCustomerForReview(exactMatches[0]);
      } else if (matches.length > 0) {
        setLookupCandidates(exactMatches.length > 0 ? exactMatches : matches);
        setLookupState("choosing");
        setLookupError(exactMatches.length > 1
          ? "More than one customer has this name. Select the correct customer."
          : "Select the intended customer from the matching results before reviewing.");
      } else {
        setLookupState("error");
        setLookupError("No customer matched this name. Correct the name or choose a customer from the directory.");
      }
    } catch (error) {
      if (error.name === "AbortError") return;
      setLookupState("error");
      setLookupError(error.message || "Customer lookup failed. Try again before reviewing.");
    }
  };

  const backToEdit = () => {
    setReviewStage("edit");
    setSubmissionError("");
  };

  const saveTransaction = async () => {
    if (submittingRef.current || reviewStage !== "review" || !selectedCustomer) return;
    const errors = getValidationErrors(draft);
    if (Object.keys(errors).length) {
      setValidationErrors(errors);
      setReviewStage("edit");
      setValidationMessage("Correct the transaction details before confirming.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setSubmissionError("");
    setRefreshError("");
    if (!idempotencyKeyRef.current) {
      idempotencyKeyRef.current = globalThis.crypto?.randomUUID?.()
        || "voice-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    }

    try {
      await createCustomerTransaction(
        selectedCustomer.id,
        { type: draft.type, amount: draft.amount.trim(), notes: draft.notes.trim() },
        { idempotencyKey: idempotencyKeyRef.current },
      );
      setSubmissionMessage("Transaction recorded successfully.");
      setReviewStage("saved");
      idempotencyKeyRef.current = null;
      try {
        const [customer, history] = await Promise.all([
          getCustomer(selectedCustomer.id),
          listCustomerTransactions(selectedCustomer.id),
        ]);
        setSavedCustomer(customer);
        setSavedTransactions(history);
      } catch (error) {
        setRefreshError("The transaction was recorded, but refreshed account information could not be loaded.");
      }
    } catch (error) {
      const fieldMessage = error.fields?.amount || Object.values(error.fields || {}).filter(Boolean).join(" ");
      setSubmissionError(fieldMessage
        ? "Please correct the transaction details. " + fieldMessage
        : error.message || "The transaction could not be recorded.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const listening = recognitionState === "listening";
  const amountIsValid = amountIsPositive(draft.amount);
  const showWaveform = listening;
  const languageLabel = languages.find((item) => item.value === language)?.label || "Tanglish";

  return (
    <div className="flex flex-col gap-6 sm:gap-8">
      <section className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge tone="success">01 / Vocal ledger</Badge>
            <span className="text-xs font-semibold text-muted">குரல் உதவியாளர்</span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">Voice Assistant</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Draft a customer credit or payment using speech or a typed transcript.
          </p>
        </div>

        <fieldset className="min-w-0">
          <legend className="mb-2 text-xs font-semibold text-slate-600">Recognition language</legend>
          <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-line bg-white p-1 shadow-card" role="group" aria-label="Recognition language">
            {languages.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={language === item.value}
                onClick={() => handleLanguageChange(item.value)}
                className={`min-h-11 rounded-lg px-3 text-sm font-semibold transition-colors ${
                  language === item.value
                    ? "bg-primary text-white"
                    : "text-slate-700 hover:bg-cream"
                }`}
              >
                <span>{item.label}</span>
                {item.value === "ta-IN" && <span className="ml-1.5 text-xs">தமிழ்</span>}
              </button>
            ))}
          </div>
        </fieldset>
      </section>

      <Card className="relative overflow-hidden bg-[radial-gradient(ellipse_at_top_right,_rgba(34,197,94,0.12),_transparent_44%),linear-gradient(145deg,#fff_15%,#f7fbf7_100%)] p-5 sm:p-8 lg:p-10">
        <div className="relative z-10 flex min-h-[280px] flex-col items-center justify-center gap-5 text-center sm:min-h-[300px]">
          <div
            className={`inline-flex min-h-9 items-center gap-2 rounded-full px-3.5 py-1 text-sm font-semibold ${
              listening ? "bg-green-100 text-primary" : "bg-cream text-slate-700"
            }`}
            aria-live="polite"
            aria-atomic="true"
          >
            <span className={`h-2.5 w-2.5 rounded-full ${listening ? "animate-pulse bg-secondary" : "bg-slate-400"}`} aria-hidden="true" />
            {statusCopy(recognitionState)}
          </div>

          <button
            type="button"
            aria-label={listening ? "Stop voice recording" : "Start voice recording"}
            disabled={!recognitionAvailable || recognitionState === "starting" || recognitionState === "stopping"}
            onClick={() => (recognitionRef.current ? stopRecognition() : startRecognition())}
            className={`relative flex h-20 w-20 shrink-0 items-center justify-center rounded-full text-3xl text-white shadow-lift transition-transform active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-400 disabled:shadow-none sm:h-24 sm:w-24 ${
              listening ? "bg-secondary ring-8 ring-green-100" : "bg-primary hover:scale-[1.03] hover:bg-primary-dark"
            }`}
          >
            {listening ? (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-7 w-7 fill-current">
                <rect x="6" y="6" width="12" height="12" rx="2" />
              </svg>
            ) : (
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-9 w-9 fill-none stroke-current" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="9" y="2" width="6" height="12" rx="3" />
                <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" />
              </svg>
            )}
          </button>
          <p className="max-w-xl text-sm leading-6 text-slate-700" aria-live="polite">
            {statusMessage}
          </p>

          {showWaveform && (
            <div className="flex h-10 items-center justify-center gap-1.5" role="img" aria-label="Live speech recognition activity">
              {[12, 22, 32, 18, 30, 14, 26, 18, 10].map((height, index) => (
                <span
                  key={index}
                  className="w-1.5 animate-pulse rounded-full bg-secondary motion-reduce:animate-none"
                  style={{ height: `${height}px`, animationDelay: `${index * 70}ms` }}
                />
              ))}
            </div>
          )}

          {errorMessage && (
            <p className="max-w-xl text-sm font-medium text-red-800" role="alert">{errorMessage}</p>
          )}
          {!recognitionAvailable && (
            <p className="max-w-xl text-sm text-slate-600">
              Speech support varies by browser. Manual transcript entry remains available below.
            </p>
          )}
          {language === "tanglish" && (
            <p className="max-w-xl text-xs leading-5 text-slate-600">
              Tanglish uses English recognition (en-IN) as a best-effort setting; it does not guarantee Tamil-English recognition accuracy.
            </p>
          )}
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">What you said</h2>
              <p className="mt-1 text-sm text-slate-600">Editable transcript · speech-to-text</p>
            </div>
            <Badge>Editable</Badge>
          </div>
          <label htmlFor="voice-transcript" className="mb-2 block text-sm font-semibold text-slate-800">
            Transcript
          </label>
          <textarea
            id="voice-transcript"
            value={transcript}
            onChange={handleTranscriptChange}
            rows={5}
            placeholder="Type a phrase such as “Ravi credit 500” or use the microphone when available."
            className="min-h-36 w-full resize-y rounded-xl border border-line bg-cream p-4 text-base leading-7 text-ink placeholder:text-slate-500 focus:border-primary focus:bg-white focus:outline-none focus:ring-2 focus:ring-green-200"
          />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-5 text-slate-600">
              Parsing is local pattern matching, not an AI model. Review every field.
            </p>
            <Button
              variant="ghost"
              onClick={() => {
                if (recognitionRef.current) stopRecognition("Recording stopped. Transcript cleared.");
                setTranscript("");
                setDraft(emptyDraft);
                setErrorMessage("");
                resetReview();
              }}
              className="shrink-0"
            >
              Clear transcript
            </Button>
          </div>
        </Card>

        <Card className="p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">Transaction preview</h2>
              <p className="mt-1 text-sm text-slate-600">Review and correct the extracted details</p>
            </div>
            <Badge tone={draft.type === "credit" ? "credit" : "success"}>
              {transcript.trim() ? "Local parse" : "Draft fields"}
            </Badge>
          </div>

          {transcript.trim() && (
            <p className={`mb-4 rounded-lg px-3 py-2 text-sm leading-5 ${
              draft.customerName && draft.amount && draft.type
                ? "bg-green-50 text-green-900"
                : "bg-amber-50 text-amber-950"
            }`} aria-live="polite">
              {draft.customerName && draft.amount && draft.type
                ? "A pattern matched. Check each field before review."
                : "Some details are unclear or missing. Fill in the fields below."}
            </p>
          )}

          <div className="space-y-4">
            <div>
              <label htmlFor="customer-name" className="mb-1.5 block text-sm font-semibold text-slate-800">
                Customer name
              </label>
              <input
                ref={customerInputRef}
                id="customer-name"
                type="text"
                autoComplete="off"
                value={draft.customerName}
                onChange={(event) => updateDraft("customerName", event.target.value)}
                aria-invalid={Boolean(validationErrors.customerName)}
                aria-describedby={validationErrors.customerName ? "customer-name-error" : undefined}
                placeholder="Enter customer name"
                className="min-h-12 w-full rounded-lg border border-line bg-white px-3.5 text-base text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
              />
              {validationErrors.customerName && (
                <p id="customer-name-error" className="mt-1 text-sm font-medium text-red-800">{validationErrors.customerName}</p>
              )}
              {lookupError && <p className="mt-1 text-sm font-medium text-red-800" role="alert">{lookupError}</p>}
              {lookupState === "choosing" && (
                <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3" role="group" aria-label="Matching customers">
                  <p className="text-sm font-semibold text-amber-950">Choose the intended customer</p>
                  <ul className="mt-2 space-y-2">
                    {lookupCandidates.map((customer) => (
                      <li key={customer.id}>
                        <button
                          type="button"
                          onClick={() => selectCustomerForReview(customer)}
                          className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white px-3 py-2 text-left text-sm hover:bg-amber-50 focus-visible:outline-primary"
                        >
                          <span className="font-semibold text-ink">{customer.name}</span>
                          <span className="shrink-0 text-slate-600">{customer.phone}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {selectedCustomer && <p className="mt-2 text-sm font-medium text-primary" role="status">Selected: {selectedCustomer.name} · {selectedCustomer.phone}</p>}
            </div>

            <div>
              <label htmlFor="transaction-amount" className="mb-1.5 block text-sm font-semibold text-slate-800">
                Amount (₹)
              </label>
              <div className="relative">
                <span aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-semibold text-slate-600">₹</span>
                <input
                  ref={amountInputRef}
                  id="transaction-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="any"
                  value={draft.amount}
                  onChange={(event) => updateDraft("amount", event.target.value)}
                  aria-invalid={Boolean(validationErrors.amount)}
                  aria-describedby={validationErrors.amount ? "transaction-amount-error" : undefined}
                  placeholder="0.00"
                  className="min-h-12 w-full rounded-lg border border-line bg-white pl-9 pr-3.5 text-base tabular-nums text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
                />
              </div>
              {validationErrors.amount && (
                <p id="transaction-amount-error" className="mt-1 text-sm font-medium text-red-800">{validationErrors.amount}</p>
              )}
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-semibold text-slate-800">Transaction type</legend>
              <div className="grid grid-cols-2 gap-3">
                <label className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-3 ${
                  draft.type === "credit" ? "border-amber-500 bg-amber-50 text-amber-950" : "border-line bg-white text-slate-700"
                }`}>
                  <input
                    ref={typeInputRef}
                    type="radio"
                    name="transaction-type"
                    value="credit"
                    checked={draft.type === "credit"}
                    onChange={() => updateDraft("type", "credit")}
                    aria-invalid={Boolean(validationErrors.type)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="text-sm font-semibold">Credit <span className="font-normal">· Udhaar</span></span>
                </label>
                <label className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg border px-3 ${
                  draft.type === "payment" ? "border-green-600 bg-green-50 text-primary" : "border-line bg-white text-slate-700"
                }`}>
                  <input
                    type="radio"
                    name="transaction-type"
                    value="payment"
                    checked={draft.type === "payment"}
                    onChange={() => updateDraft("type", "payment")}
                    aria-invalid={Boolean(validationErrors.type)}
                    className="h-4 w-4 accent-primary"
                  />
                  <span className="text-sm font-semibold">Payment <span className="font-normal">· Received</span></span>
                </label>
              </div>
              {validationErrors.type && (
                <p className="mt-1 text-sm font-medium text-red-800">{validationErrors.type}</p>
              )}
            </fieldset>

            <div>
              <label htmlFor="transaction-notes" className="mb-1.5 block text-sm font-semibold text-slate-800">Notes (optional)</label>
              <textarea
                id="transaction-notes"
                value={draft.notes}
                onChange={(event) => updateDraft("notes", event.target.value)}
                rows={2}
                maxLength={1000}
                placeholder="Add a note for this transaction"
                className="w-full resize-y rounded-lg border border-line bg-white px-3.5 py-3 text-sm leading-6 text-ink placeholder:text-slate-500 focus:border-primary focus:outline-none focus:ring-2 focus:ring-green-200"
              />
            </div>

            <div className="flex items-center justify-between border-t border-line pt-3 text-sm">
              <span className="font-medium text-slate-600">Amount to review</span>
              <span className="font-bold tabular-nums text-primary">
                {amountIsValid ? `₹${formatCurrency(draft.amount)}` : "—"}
              </span>
            </div>
          </div>
        </Card>
      </div>

      <Card className="border-primary bg-primary p-5 text-white shadow-lift sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-lg font-semibold">Review before anything is recorded</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-green-100">
              Nothing is saved automatically. After you confirm the customer, amount and transaction type, the server will record it.
            </p>
          </div>
          <Button
            onClick={beginReview}
            disabled={lookupState === "loading" || submitting}
            className="w-full shrink-0 bg-secondary text-primary hover:bg-green-300 md:w-auto"
          >
            {lookupState === "loading" ? "Finding customer…" : "Find customer & review"}
          </Button>
        </div>
        {validationMessage && (
          <p className="mt-4 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold" role="alert">
            {validationMessage}
          </p>
        )}
      </Card>

      {reviewStage === "review" && (
        <Card className="p-5 sm:p-6">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-primary">Confirmation required</p>
              <h2 className="mt-2 text-xl font-bold text-ink">Confirm this transaction</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700">
                Check the customer and transaction details. Nothing is recorded until you confirm below.
              </p>
            </div>
            <Badge tone={draft.type === "credit" ? "credit" : "success"}>
              {draft.type === "credit" ? "Credit" : "Payment"}
            </Badge>
          </div>

          <dl className="mt-5 grid gap-3 rounded-xl border border-line bg-cream p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Customer</dt>
              <dd className="mt-1 break-words font-semibold text-ink">{selectedCustomer?.name || draft.customerName.trim()}</dd>
              <dd className="mt-1 text-sm text-slate-600">{selectedCustomer?.phone}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Amount</dt>
              <dd className="mt-1 font-bold tabular-nums text-primary">{"\u20b9"}{formatCurrency(draft.amount)}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Transaction type</dt>
              <dd className="mt-1 font-semibold text-ink">{draft.type === "credit" ? "Credit" : "Payment"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Recognition language</dt>
              <dd className="mt-1 font-semibold text-ink">{languageLabel}</dd>
            </div>
            {draft.notes.trim() && <div className="sm:col-span-2 lg:col-span-3"><dt className="text-xs font-semibold uppercase tracking-wide text-slate-600">Notes</dt><dd className="mt-1 break-words text-ink">{draft.notes.trim()}</dd></div>}
          </dl>

          {submissionError && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm leading-6 text-red-900" role="alert">{submissionError}</p>}

          <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button variant="ghost" onClick={backToEdit} disabled={submitting}>Edit details</Button>
            <Button onClick={saveTransaction} disabled={submitting} aria-busy={submitting}>
              {submitting ? "Recording..." : "Confirm and record transaction"}
            </Button>
          </div>
        </Card>
      )}

      {reviewStage === "saved" && (
        <Card className="border-green-200 bg-green-50/50 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">Confirmed by server</p>
          <h2 className="mt-2 text-xl font-bold text-ink">Transaction recorded</h2>
          <p className="mt-2 text-sm leading-6 text-green-950" role="status" aria-live="polite">{submissionMessage}</p>
          {savedCustomer && <p className="mt-3 text-sm font-semibold text-ink">Current outstanding balance: {"\u20b9"}{formatCurrency(savedCustomer.outstanding_balance)}</p>}
          {refreshError && <p className="mt-3 text-sm text-amber-900" role="status">{refreshError}</p>}
          {savedTransactions.length > 0 && (
            <div className="mt-4 border-t border-green-200 pt-3">
              <h3 className="text-sm font-semibold text-ink">Latest customer activity</h3>
              <ul className="mt-2 space-y-1 text-sm text-slate-700">
                {savedTransactions.slice(0, 3).map((transaction) => (
                  <li key={transaction.id}>{transaction.type === "payment" ? "Payment" : "Credit"} - {"\u20b9"}{formatCurrency(transaction.amount)}{transaction.notes ? " - " + transaction.notes : ""}</li>
                ))}
              </ul>
            </div>
          )}
          <Button
            className="mt-5"
            onClick={() => {
              setTranscript("");
              setDraft(emptyDraft);
              setSelectedCustomer(null);
              setLookupState("idle");
              setLookupCandidates([]);
              setLookupError("");
              setReviewStage("edit");
              setSubmissionMessage("");
              setSavedCustomer(null);
              setSavedTransactions([]);
            }}
          >
            Start another transaction
          </Button>
        </Card>
      )}

      <p className="text-center text-xs leading-5 text-slate-600">
        Speech recognition support and language quality vary by browser and device. Manual entry is always available.
      </p>
    </div>
  );
}
