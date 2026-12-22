import re
from html.parser import HTMLParser

from django.conf import settings
from django.test import SimpleTestCase

DJANGO_TAG = re.compile(r"{%.*?%}|{{.*?}}|{#.*?#}")
OTHER_SITE = r"((?:https?:)?//[^\s\"'),]*)"
# Base64 may start with "//", so the comma before it doesn't start an address.
IN_ATTRIBUTE = re.compile(r"(?:^|\s|(?<!base64),)" + OTHER_SITE)
IN_CSS_OR_IMPORT = re.compile(
    r"(?:url\(\s*[\"']?|\b(?:import|from)[\s(]*[\"'])" + OTHER_SITE
)
LOADING_ATTRIBUTES = {"src", "srcset", "imagesrcset", "poster", "data"}
LINK_ATTRIBUTES = {"href", "xlink:href"}
FOLLOWED_TAGS = {"a", "area"}


class OtherSiteLoads(HTMLParser):
    def __init__(self, template: str) -> None:
        super().__init__()
        self.addresses: list[str] = []
        # Quotes inside a Django tag would end the HTML attribute that holds it.
        self.feed(DJANGO_TAG.sub(" ", template))
        self.close()

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        for name, value in attrs:
            if name in LOADING_ATTRIBUTES or (
                name in LINK_ATTRIBUTES and tag not in FOLLOWED_TAGS
            ):
                self.addresses += IN_ATTRIBUTE.findall(value or "")
            self.addresses += IN_CSS_OR_IMPORT.findall(value or "")

    def handle_data(self, data: str) -> None:
        self.addresses += IN_CSS_OR_IMPORT.findall(data)


class TemplateTests(SimpleTestCase):
    def test_no_template_loads_anything_from_another_site(self):
        """SYS-V30: scripts, styles, images, frames and media come from the instance."""
        templates = sorted(settings.BASE_DIR.rglob("*.html"))
        self.assertTrue(templates, f"no templates found under {settings.BASE_DIR}")

        loads = [
            f"{path.relative_to(settings.BASE_DIR)}: {address}"
            for path in templates
            for address in OtherSiteLoads(path.read_text()).addresses
        ]

        self.assertEqual(loads, [], "loaded from another site:\n" + "\n".join(loads))
