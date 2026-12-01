"""Keep the invitation on the exact hostname the operator configured, never a redirect."""
import re


def public_origin(url, host):
    label = r'[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?'
    if (not isinstance(host, str) or len(host) > 253 or not re.fullmatch(rf'(?:{label}\.)+[a-z]{{2,63}}', host)
            or url not in ('https://' + host, 'https://' + host + '/')):
        raise ValueError('Set the exact review HTTPS origin and independently configured public hostname')
    return 'https://' + host
