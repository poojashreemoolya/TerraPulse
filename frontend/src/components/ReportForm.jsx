import { useState } from 'react'
import { AlertCircle, CheckCircle2, MapPin, Send } from 'lucide-react'
import { submitReport } from '../services/api'

const INITIAL_FORM = {
  report_type: 'flood',
  severity: 'medium',
  latitude: '',
  longitude: '',
  description: '',
  photo_url: '',
}

const REPORT_TYPE_OPTIONS = [
  { value: 'flood', label: 'Flood' },
  { value: 'waterlogging', label: 'Waterlogging' },
  { value: 'heat', label: 'Extreme Heat' },
]

const SEVERITY_OPTIONS = [
  { value: 'low', label: 'Low', activeClass: 'border-emerald-500 bg-emerald-50 text-emerald-800' },
  { value: 'medium', label: 'Medium', activeClass: 'border-amber-500 bg-amber-50 text-amber-800' },
  { value: 'high', label: 'High', activeClass: 'border-rose-500 bg-rose-50 text-rose-800' },
]

function ReportForm({ onReportSubmitted }) {
  const [formData, setFormData] = useState(INITIAL_FORM)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLocating, setIsLocating] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [photoPreview, setPhotoPreview] = useState('')

  function handleChange(event) {
    const { name, value } = event.target
    setFormData((prev) => ({ ...prev, [name]: value }))
    if (error) setError('')
    if (successMessage) setSuccessMessage('')
  }

  function handlePhotoChange(event) {
    const file = event.target.files && event.target.files[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      setFormData((prev) => ({ ...prev, photo_url: result }))
      setPhotoPreview(result)
      if (error) setError('')
    }
    reader.onerror = () => setError('Could not read the selected photo.')
    reader.readAsDataURL(file)
  }

  function handleRemovePhoto() {
    setFormData((prev) => ({ ...prev, photo_url: '' }))
    setPhotoPreview('')
  }

  function handleUseCurrentLocation() {
    if (!navigator.geolocation) {
      setError('Location detection is not supported by your browser.')
      return
    }

    setIsLocating(true)
    setError('')
    setSuccessMessage('')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setFormData((prev) => ({
          ...prev,
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
        }))
        setIsLocating(false)
      },
      () => {
        setError('Could not read your location. Please enter coordinates manually.')
        setIsLocating(false)
      },
      { timeout: 10000 },
    )
  }

  function validateForm() {
    const latText = String(formData.latitude).trim()
    const lonText = String(formData.longitude).trim()
    const lat = Number(latText)
    const lon = Number(lonText)

    if (latText === '' || !Number.isFinite(lat) || lat < -90 || lat > 90) {
      return 'Please enter a valid latitude between -90 and 90.'
    }
    if (lonText === '' || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      return 'Please enter a valid longitude between -180 and 180.'
    }
    return ''
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setSuccessMessage('')

    const validationError = validateForm()
    if (validationError) {
      setError(validationError)
      return
    }

    setIsSubmitting(true)
    try {
      const createdReport = await submitReport({
        report_type: formData.report_type,
        severity: formData.severity,
        latitude: Number(formData.latitude),
        longitude: Number(formData.longitude),
        description: formData.description.trim() || null,
        photo_url: formData.photo_url.trim() || null,
      })

      setFormData(INITIAL_FORM)
      setPhotoPreview('')
      setSuccessMessage('Report submitted and saved to the community feed.')
      if (onReportSubmitted) {
        onReportSubmitted(createdReport)
      }
    } catch (err) {
      setError(err.message || 'Failed to submit report.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-slate-900">Submit a Report</h2>
        <p className="mt-1 text-sm text-slate-600">
          Share local flood, waterlogging, or extreme heat observations.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <div>
          <label
            htmlFor="report_type"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Issue Type
          </label>
          <select
            id="report_type"
            name="report_type"
            value={formData.report_type}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          >
            {REPORT_TYPE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">
            Severity Level
          </span>
          <div className="grid grid-cols-3 gap-2">
            {SEVERITY_OPTIONS.map((option) => {
              const isSelected = formData.severity === option.value
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() =>
                    setFormData((prev) => ({ ...prev, severity: option.value }))
                  }
                  className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${
                    isSelected
                      ? option.activeClass
                      : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {option.label}
                </button>
              )
            })}
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-sm font-medium text-slate-700">Location</span>
            <button
              type="button"
              onClick={handleUseCurrentLocation}
              disabled={isLocating}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-800 disabled:opacity-50"
            >
              <MapPin className="h-3.5 w-3.5" />
              {isLocating ? 'Detecting...' : 'Use my location'}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="latitude" className="sr-only">
                Latitude
              </label>
              <input
                id="latitude"
                name="latitude"
                type="number"
                step="any"
                required
                placeholder="Latitude (e.g. 12.9716)"
                value={formData.latitude}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
            <div>
              <label htmlFor="longitude" className="sr-only">
                Longitude
              </label>
              <input
                id="longitude"
                name="longitude"
                type="number"
                step="any"
                required
                placeholder="Longitude (e.g. 77.5946)"
                value={formData.longitude}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
              />
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="description"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Description
          </label>
          <textarea
            id="description"
            name="description"
            rows={3}
            placeholder="Describe what you observe (water depth, shaded area needed, blocked drain...)"
            value={formData.description}
            onChange={handleChange}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
        </div>

        <div>
          <label
            htmlFor="photo_file"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Photo <span className="font-normal text-slate-400">(optional, from camera or gallery)</span>
          </label>
          <input
            id="photo_file"
            name="photo_file"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePhotoChange}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 file:mr-3 file:rounded-md file:border-0 file:bg-teal-50 file:px-3 file:py-1.5 file:text-sm file:font-medium file:text-teal-700 hover:file:bg-teal-100 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20"
          />
          {photoPreview && (
            <div className="mt-3 space-y-2">
              <img
                src={photoPreview}
                alt="Selected report photo preview"
                className="max-h-48 w-full rounded-lg border border-slate-200 object-contain"
              />
              <button
                type="button"
                onClick={handleRemovePhoto}
                className="text-xs font-medium text-rose-700 hover:text-rose-800"
              >
                Remove photo
              </button>
            </div>
          )}
        </div>

        <div>
          <label
            htmlFor="photo_url"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Photo URL <span className="font-normal text-slate-400">(optional, if not uploading a file)</span>
          </label>
          <input
            id="photo_url"
            name="photo_url"
            type="url"
            placeholder="https://example.com/photo.jpg"
            value={formData.photo_url.startsWith('data:') ? '' : formData.photo_url}
            onChange={handleChange}
            disabled={Boolean(photoPreview)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <Send className="h-4 w-4" />
          {isSubmitting ? 'Submitting...' : 'Submit Report'}
        </button>
      </form>
    </section>
  )
}

export default ReportForm
