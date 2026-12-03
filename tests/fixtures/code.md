# Code blocks

```python
from dataclasses import dataclass


@dataclass
class Point:
    x: float
    y: float

    def distance(self, other: "Point") -> float:
        return ((self.x - other.x) ** 2 + (self.y - other.y) ** 2) ** 0.5


# A deliberately long line that must wrap instead of being cut off in the exported image:
x = value_000 + value_001 + value_002 + value_003 + value_004 + value_005 + value_006 + value_007 + value_008 + value_009 + value_010 + value_011 + value_012 + value_013 + value_014 + value_015 + value_016 + value_017
```

```typescript
interface User {
  id: number;
  name: string;
  roles?: readonly string[];
}

export async function fetchUser(id: number): Promise<User> {
  const response = await fetch(`/api/users/${id}`);
  if (!response.ok) throw new Error(`Request failed with status ${response.status}`);
  return (await response.json()) as User;
}
```

```bash
#!/usr/bin/env bash
set -euo pipefail

for file in ./logs/*.log; do
  if grep -q "ERROR" "$file"; then
    echo "Found errors in $file" && gzip --keep --best "$file" && mv "$file.gz" ./archive/ && echo "Archived $file to ./archive/ after compressing it with the best ratio"
  fi
done
```

```
Plain block without a language: <b>not bold</b>
```
