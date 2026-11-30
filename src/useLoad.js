import { useCallback, useEffect, useState } from 'react'

// Runs an async loader on mount (and whenever `deps` change). Ignores results from stale calls.
export default function useLoad(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let current = true
    setState((previous) => ({ ...previous, loading: true, error: null }))

    loader()
      .then((data) => current && setState({ data, loading: false, error: null }))
      .catch((error) => {
        console.error(error)
        if (current) setState({ data: null, loading: false, error })
      })

    return () => {
      current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, version])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { ...state, reload }
}
