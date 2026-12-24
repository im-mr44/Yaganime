import requests as _requests
class Session(_requests.Session):
    def request(self, method, url, **kwargs):
        kwargs.pop("impersonate", None)
        return super().request(method, url, **kwargs)
    def get(self, url, **kwargs):
        kwargs.pop("impersonate", None)
        return super().get(url, **kwargs)
    def post(self, url, **kwargs):
        kwargs.pop("impersonate", None)
        return super().post(url, **kwargs)
