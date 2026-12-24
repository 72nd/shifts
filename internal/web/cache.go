package web

import (
	"crypto/sha256"
	"fmt"
	"io/fs"
	"net/http"
)

// fileETags hashes every file of an embedded filesystem once at startup. Embedded files have no
// modification time, so the hash is the only thing a browser can revalidate them with.
// The keys are the file paths within fsys.
func fileETags(fsys fs.FS) (map[string]string, error) {
	etags := map[string]string{}
	err := fs.WalkDir(fsys, ".", func(path string, d fs.DirEntry, err error) error {
		if err != nil || d.IsDir() {
			return err
		}
		data, err := fs.ReadFile(fsys, path)
		if err != nil {
			return err
		}
		// Weak: the same file is served plain and gzipped
		etags[path] = fmt.Sprintf(`W/"%x"`, sha256.Sum256(data))
		return nil
	})
	return etags, err
}

// setFileCacheHeaders makes the browser keep a file but ask before every use whether it is still
// current, so a new release is picked up at once. http.ServeContent answers the matching
// If-None-Match with 304. Unknown paths get no headers.
func (s *Server) setFileCacheHeaders(w http.ResponseWriter, path string) {
	if etag, ok := s.etags[path]; ok {
		w.Header().Set("ETag", etag)
		w.Header().Set("Cache-Control", "no-cache")
	}
}
